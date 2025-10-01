

```cpp

void Transport::ReceiveRtpPacket(RTC::RtpPacket* packet)
 {
  MS_TRACE();

#ifdef MS_RTC_LOGGER_RTP 
  // 设置RTP日志记录中的传输ID
  packet->logger.recvTransportId = this->id;
#endif

  // 应用Transport的RTP头部扩展ID，以便RTP监听器可以使用它们.
  packet->SetMidExtensionId(this->recvRtpHeaderExtensionIds.mid);
  packet->SetRidExtensionId(this->recvRtpHeaderExtensionIds.rid);
  packet->SetRepairedRidExtensionId(this->recvRtpHeaderExtensionIds.rrid);
  packet->SetAbsSendTimeExtensionId(this->recvRtpHeaderExtensionIds.absSendTime);
  packet->SetTransportWideCc01ExtensionId(this->recvRtpHeaderExtensionIds.transportWideCc01);

  // 获取当前时间（毫秒）
  auto nowMs = DepLibUV::GetTimeMs();

  // 供给TransportCongestionControlServer.
  if (this->tccServer)
  {
   this->tccServer->IncomingPacket(nowMs, packet);
  }

  // 获取关联的Producer.
  RTC::Producer* producer = this->rtpListener.GetProducer(packet);

  if (!producer)
  {
#ifdef MS_RTC_LOGGER_RTP
   packet->logger.Dropped(RtcLogger::RtpPacket::DropReason::PRODUCER_NOT_FOUND);
#endif

   MS_WARN_TAG(
     rtp,
     "no suitable Producer for received RTP packet [ssrc:%" PRIu32 ", payloadType:%" PRIu8 "]",
     packet->GetSsrc(),
     packet->GetPayloadType());

   // 通知子类移除此SSRC.
   RecvStreamClosed(packet->GetSsrc());

   delete packet;

   return;
  }

  // MS_DEBUG_DEV(
  //   "RTP packet received [ssrc:%" PRIu32 ", payloadType:%" PRIu8 ", producerId:%s]",
  //   packet->GetSsrc(),
  //   packet->GetPayloadType(),
  //   producer->id.c_str());

  // 将RTP数据包传递给相应的Producer.
  auto result = producer->ReceiveRtpPacket(packet);

  switch (result)
  {
   case RTC::Producer::ReceiveRtpPacketResult::MEDIA:
    this->recvRtpTransmission.Update(packet);
    break;
   case RTC::Producer::ReceiveRtpPacketResult::RETRANSMISSION:
    this->recvRtxTransmission.Update(packet);
    break;
   case RTC::Producer::ReceiveRtpPacketResult::DISCARDED:
    // Tell the child class to remove this SSRC.
    RecvStreamClosed(packet->GetSsrc());
    break;
   default:;
  }

  delete packet;
 }



 Producer::ReceiveRtpPacketResult Producer::ReceiveRtpPacket(RTC::RtpPacket* packet)
 {
  MS_TRACE();

#ifdef MS_RTC_LOGGER_RTP
  packet->logger.producerId = this->id;
#endif

  // Reset current packet.
  this->currentRtpPacket = nullptr;

  // Count number of RTP streams.
  auto numRtpStreamsBefore = this->mapSsrcRtpStream.size();

  auto* rtpStream = GetRtpStream(packet);

  if (!rtpStream)
  {
   MS_WARN_TAG(rtp, "no stream found for received packet [ssrc:%" PRIu32 "]", packet->GetSsrc());

#ifdef MS_RTC_LOGGER_RTP
   packet->logger.Dropped(RtcLogger::RtpPacket::DropReason::RECV_RTP_STREAM_NOT_FOUND);
#endif

   return ReceiveRtpPacketResult::DISCARDED;
  }

  // Pre-process the packet.
  PreProcessRtpPacket(packet);

  ReceiveRtpPacketResult result;
  bool isRtx{ false };

  // Media packet.
  if (packet->GetSsrc() == rtpStream->GetSsrc())
  {
   result = ReceiveRtpPacketResult::MEDIA;

   // Process the packet.
   if (!rtpStream->ReceivePacket(packet))
   {
    // May have to announce a new RTP stream to the listener.
    if (this->mapSsrcRtpStream.size() > numRtpStreamsBefore)
    {
     NotifyNewRtpStream(rtpStream);
    }

#ifdef MS_RTC_LOGGER_RTP
    packet->logger.Dropped(RtcLogger::RtpPacket::DropReason::RECV_RTP_STREAM_DISCARDED);
#endif

    return result;
   }
  }
  // RTX packet.
  else if (packet->GetSsrc() == rtpStream->GetRtxSsrc())
  {
   result = ReceiveRtpPacketResult::RETRANSMISSION;
   isRtx  = true;

   // Process the packet.
   if (!rtpStream->ReceiveRtxPacket(packet))
   {
#ifdef MS_RTC_LOGGER_RTP
    packet->logger.Dropped(RtcLogger::RtpPacket::DropReason::RECV_RTP_STREAM_NOT_FOUND);
#endif

    return result;
   }
  }
  // Should not happen.
  else
  {
   MS_ABORT("found stream does not match received packet");
  }

  if (packet->IsKeyFrame())
  {
   MS_DEBUG_TAG(
     rtp,
     "key frame received [ssrc:%" PRIu32 ", seq:%" PRIu16 "]",
     packet->GetSsrc(),
     packet->GetSequenceNumber());

   // Tell the keyFrameRequestManager.
   if (this->keyFrameRequestManager)
   {
    this->keyFrameRequestManager->KeyFrameReceived(packet->GetSsrc());
   }
  }

  // May have to announce a new RTP stream to the listener.
  if (this->mapSsrcRtpStream.size() > numRtpStreamsBefore)
  {
   // Request a key frame for this stream since we may have lost the first packets
   // (do not do it if this is a key frame).
   if (this->keyFrameRequestManager && !this->paused && !packet->IsKeyFrame())
   {
    this->keyFrameRequestManager->ForceKeyFrameNeeded(packet->GetSsrc());
   }

   // Update current packet.
   this->currentRtpPacket = packet;

   NotifyNewRtpStream(rtpStream);

   // Reset current packet.
   this->currentRtpPacket = nullptr;
  }

  // If paused stop here.
  if (this->paused)
  {
   return result;
  }

  // May emit 'trace' event.
  EmitTraceEventRtpAndKeyFrameTypes(packet, isRtx);

  // Mangle the packet before providing the listener with it.
  if (!MangleRtpPacket(packet, rtpStream))
  {
   return ReceiveRtpPacketResult::DISCARDED;
  }

  // Post-process the packet.
  PostProcessRtpPacket(packet);

  this->listener->OnProducerRtpPacketReceived(this, packet);

  return result;
 }

 
 bool RtpStreamRecv::ReceivePacket(RTC::RtpPacket* packet)
 {
  MS_TRACE();

  // Call the parent method.
  if (!RTC::RtpStream::ReceiveStreamPacket(packet))
  {
   MS_WARN_TAG(rtp, "packet discarded");

   return false;
  }

  // Process the packet at codec level.
  if (packet->GetPayloadType() == GetPayloadType())
  {
   RTC::Codecs::Tools::ProcessRtpPacket(packet, GetMimeType());
  }

  // Pass the packet to the NackGenerator.
  if (this->params.useNack)
  {
   // If there is RTX just provide the NackGenerator with the packet.
   if (HasRtx())
   {
    this->nackGenerator->ReceivePacket(packet, /*isRecovered*/ false);
   }
   // If there is no RTX and NackGenerator returns true it means that it
   // was a NACKed packet.
   else if (this->nackGenerator->ReceivePacket(packet, /*isRecovered*/ false))
   {
    // Mark the packet as retransmitted and repaired.
    RTC::RtpStream::PacketRetransmitted(packet);
    RTC::RtpStream::PacketRepaired(packet);
   }
  }

  // Calculate Jitter.
  CalculateJitter(packet->GetTimestamp());

  // Padding only packet, do not consider it for counter increase nor
  // stream activation.
  if (packet->GetPayloadLength() == 0)
  {
   return true;
  }

  // Increase transmission counter.
  this->transmissionCounter.Update(packet);

  // Increase media transmission counter.
  this->mediaTransmissionCounter.Update(packet);

  // Not inactive anymore.
  if (this->inactive)
  {
   this->inactive = false;

   ResetScore(10, /*notify*/ true);
  }

  // Restart the inactivityCheckPeriodicTimer.
  if (this->inactivityCheckPeriodicTimer)
  {
   this->inactivityCheckPeriodicTimer->Restart();
  }

  return true;
 }

 inline void Transport::OnProducerRtpPacketReceived(RTC::Producer* producer, RTC::RtpPacket* packet)
 {
  MS_TRACE();

  this->listener->OnTransportProducerRtpPacketReceived(this, producer, packet);
 }

  inline void Router::OnTransportProducerRtpPacketReceived(
   RTC::Transport* /*transport*/, RTC::Producer* producer, RTC::RtpPacket* packet)
 {
  MS_TRACE();

#ifdef MS_RTC_LOGGER_RTP
  packet->logger.routerId = this->id;
#endif

  auto& consumers = this->mapProducerConsumers.at(producer);

  if (!consumers.empty())
  {
   // Cloned ref-counted packet that RtpStreamSend will store for as long as
   // needed avoiding multiple allocations unless absolutely necessary.
   // Clone only happens if needed.
   std::shared_ptr<RTC::RtpPacket> sharedPacket;

#ifdef MS_LIBURING_SUPPORTED
   // Activate liburing usage.
   DepLibUring::SetActive();
#endif

   for (auto* consumer : consumers)
   {
    // Update MID RTP extension value.
    const auto& mid = consumer->GetRtpParameters().mid;

    if (!mid.empty())
    {
     packet->UpdateMid(mid);
    }

    consumer->SendRtpPacket(packet, sharedPacket);
   }

#ifdef MS_LIBURING_SUPPORTED
   // Submit all prepared submission entries.
   DepLibUring::Submit();
#endif
  }

  auto it = this->mapProducerRtpObservers.find(producer);

  if (it != this->mapProducerRtpObservers.end())
  {
   auto& rtpObservers = it->second;

   for (auto* rtpObserver : rtpObservers)
   {
    rtpObserver->ReceiveRtpPacket(producer, packet);
   }
  }
 }


```