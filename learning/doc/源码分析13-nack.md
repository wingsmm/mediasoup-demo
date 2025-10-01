
```cpp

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


```

```cpp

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


```

```cpp
 // Returns true if this is a found nacked packet. False otherwise.
 // 如果这是一个找到的丢失的数据包，则返回true。否则返回false.
 bool NackGenerator::ReceivePacket(RTC::RtpPacket* packet, bool isRecovered)
 {
  MS_TRACE();

  const uint16_t seq    = packet->GetSequenceNumber();
  const bool isKeyFrame = packet->IsKeyFrame();

  if (!this->started)
  {
   this->started = true;
   this->lastSeq = seq;

   if (isKeyFrame)
   {
    this->keyFrameList.insert(seq);
   }

   return false;
  }

  // Obviously never nacked, so ignore.
  // 显然从未丢失，所以忽略。
  if (seq == this->lastSeq)
  {
   return false;
  }

  // May be an out of order packet, or already handled retransmitted packet,
  // or a retransmitted packet.
  // 可能是一个乱序的数据包，或者是一个已经处理过的重传数据包，或者是一个需要重传的数据包。
  if (SeqManager<uint16_t>::IsSeqLowerThan(seq, this->lastSeq))
  {
   auto it = this->nackList.find(seq);

   // It was a nacked packet.
   // 这是一个已经请求重传的数据包。
   if (it != this->nackList.end())
   {
    MS_DEBUG_DEV(
      "NACKed packet received [ssrc:%" PRIu32 ", seq:%" PRIu16 ", recovered:%s]",
      packet->GetSsrc(),
      packet->GetSequenceNumber(),
      isRecovered ? "true" : "false");

    MS_DEBUG_DEV(
     "接收到已请求重传的数据包 [ssrc:%" PRIu32 ", seq:%" PRIu16 ", 恢复:%s]",
     packet->GetSsrc(),
     packet->GetSequenceNumber(),
     isRecovered ? "是" : "否");

    auto retries = it->second.retries;

    this->nackList.erase(it);

    return retries != 0;
   }

   // Out of order packet or already handled NACKed packet.
   // 乱序数据包或已处理过的请求重传数据包.
   if (!isRecovered)
   {
    // MS_WARN_DEV(
    //   "ignoring older packet not present in the NACK list [ssrc:%" PRIu32 ", seq:%" PRIu16 "]",
    //   packet->GetSsrc(),
    //   packet->GetSequenceNumber());
    MS_WARN_DEV(
     "忽略不在请求重传列表中的旧数据包 [ssrc:%" PRIu32 ", seq:%" PRIu16 "]",
     packet->GetSsrc(),
     packet->GetSequenceNumber());
   }

   return false;
  }

  // If we are here it means that we may have lost some packets so seq is
  // newer than the latest seq seen.
  // 如果我们在这里，那意味着我们可能丢失了一些数据包，所以seq比最后看到的最新的seq要新。

  if (isKeyFrame)
  {
   this->keyFrameList.insert(seq);
  }

  // Remove old keyframes.
  // 移除旧的关键帧。
  {
   auto it = this->keyFrameList.lower_bound(seq - MaxPacketAge);

   if (it != this->keyFrameList.begin())
   {
    this->keyFrameList.erase(this->keyFrameList.begin(), it);
   }
  }

  if (isRecovered)
  {
   this->recoveredList.insert(seq);

   // Remove old ones so we don't accumulate recovered packets.
   // 移除旧的，这样我们就不会积累已恢复的数据包。
   auto it = this->recoveredList.lower_bound(seq - MaxPacketAge);

   if (it != this->recoveredList.begin())
   {
    this->recoveredList.erase(this->recoveredList.begin(), it);
   }

   // Do not let a packet pass if it's newer than last seen seq and came via
   // RTX.
   // 如果数据包比最后看到的seq更新，并且是通过RTX传输的，那么不允许它通过。
   return false;
  }

  AddPacketsToNackList(this->lastSeq + 1, seq);

  this->lastSeq = seq;

  // Check if there are any nacks that are waiting for this seq number.
  // 检查是否有任何等待此seq号的请求重传。

  const std::vector<uint16_t> nackBatch = GetNackBatch(NackFilter::SEQ);

  if (!nackBatch.empty())
  {
   this->listener->OnNackGeneratorNackRequired(nackBatch);
  }

  // This is important. Otherwise the running timer (filter:TIME) would be
  // interrupted and NACKs would never been sent more than once for each seq.
  // 这很重要。否则，正在运行的计时器（filter:TIME）将被中断，并且对于每个seq，NACKS将永远不会被多次发送。

  if (!this->timer->IsActive())
  {
   MayRunTimer();
  }

  return false;
 }


```