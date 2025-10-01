`Transport` 类处理的指令主要包括与传输层（如WebRTC的传输）相关的操作。以下是根据提供的 `Transport::HandleRequest` 函数整理的指令列表：

1. **设置最大入站比特率 (`TRANSPORT_SET_MAX_INCOMING_BITRATE`)**:
   - 设置传输允许的最大入站比特率。

2. **设置最大出站比特率 (`TRANSPORT_SET_MAX_OUTGOING_BITRATE`)**:
   - 设置传输允许的最大出站比特率。

3. **设置最小出站比特率 (`TRANSPORT_SET_MIN_OUTGOING_BITRATE`)**:
   - 设置传输允许的最小出站比特率。

4. **产生媒体流 (`TRANSPORT_PRODUCE`)**:
   - 在传输上创建一个新的生产者（`Producer`），用于发送媒体流。

5. **消费媒体流 (`TRANSPORT_CONSUME`)**:
   - 在传输上创建一个新的消费者（`Consumer`），用于接收特定的生产者发送的媒体流。

6. **产生数据 (`TRANSPORT_PRODUCE_DATA`)**:
   - 在传输上创建一个新的数据生产者（`DataProducer`），用于发送数据。

7. **消费数据 (`TRANSPORT_CONSUME_DATA`)**:
   - 在传输上创建一个新的数据消费者（`DataConsumer`），用于接收特定的数据生产者发送的数据。

8. **启用跟踪事件 (`TRANSPORT_ENABLE_TRACE_EVENT`)**:
   - 启用或禁用特定类型的跟踪事件，如BWE（带宽估算）或probation（试用期）事件。

9. **关闭生产者 (`TRANSPORT_CLOSE_PRODUCER`)**:
   - 关闭一个已存在的生产者。

10. **关闭消费者 (`TRANSPORT_CLOSE_CONSUMER`)**:
    - 关闭一个已存在的消费者。

11. **关闭数据生产者 (`TRANSPORT_CLOSE_DATAPRODUCER`)**:
    - 关闭一个已存在的数据生产者。

12. **关闭数据消费者 (`TRANSPORT_CLOSE_DATACONSUMER`)**:
    - 关闭一个已存在的数据消费者。

这些指令涵盖了传输层的主要操作，包括媒体流和数据的产生、消费以及比特率的设置，同时也包括了对跟踪事件的控制。这些功能对于实现一个完整且灵活的WebRTC通信系统是至关重要的。

```cpp

   case Channel::ChannelRequest::Method::TRANSPORT_PRODUCE:
   {
    // 从请求中获取生产者信息 
    const auto* body = request->data->body_as<FBS::Transport::ProduceRequest>();
    auto producerId  = body->producerId()->str();

    // 检查是否已存在具有相同producerId的生产者  
    if (this->mapProducers.find(producerId) != this->mapProducers.end())
    {
     MS_THROW_ERROR("a Producer with same producerId already exists");
    }

    // This may throw.
    auto* producer = new RTC::Producer(this->shared, producerId, this, body);

    // 将生产者添加到RtpListener中  
    // 这可能会抛出异常。如果抛出，则删除生产者并重新抛出异常  
    try
    {
     this->rtpListener.AddProducer(producer);
    }
    catch (const MediaSoupError& error)
    {
     delete producer;

     throw;
    }

    // 通知监听器  
    // 如果已存在具有相同ID的生产者，则可能会抛出异常  
    try
    {
     this->listener->OnTransportNewProducer(this, producer);
    }
    catch (const MediaSoupError& error)
    {
     this->rtpListener.RemoveProducer(producer);

     delete producer;

     throw;
    }

    // 将生产者添加到映射中
    this->mapProducers[producerId] = producer;

    MS_DEBUG_DEV("Producer created [producerId:%s]", producerId.c_str());

    // 获取生产者的RTP头扩展，并将它们添加到传输中  
    // 注意：Producer::GetRtpHeaderExtensionIds() 返回的是生产者原始的  
    // 头扩展ID（而不是它们映射后的值）  
    const auto& producerRtpHeaderExtensionIds = producer->GetRtpHeaderExtensionIds();

    if (producerRtpHeaderExtensionIds.mid != 0u)
    {
     this->recvRtpHeaderExtensionIds.mid = producerRtpHeaderExtensionIds.mid;
    }

    if (producerRtpHeaderExtensionIds.rid != 0u)
    {
     this->recvRtpHeaderExtensionIds.rid = producerRtpHeaderExtensionIds.rid;
    }

    if (producerRtpHeaderExtensionIds.rrid != 0u)
    {
     this->recvRtpHeaderExtensionIds.rrid = producerRtpHeaderExtensionIds.rrid;
    }

    if (producerRtpHeaderExtensionIds.absSendTime != 0u)
    {
     this->recvRtpHeaderExtensionIds.absSendTime = producerRtpHeaderExtensionIds.absSendTime;
    }

    if (producerRtpHeaderExtensionIds.transportWideCc01 != 0u)
    {
     this->recvRtpHeaderExtensionIds.transportWideCc01 =
       producerRtpHeaderExtensionIds.transportWideCc01;
    }

    // 创建状态响应 
    auto responseOffset = FBS::Transport::CreateProduceResponse(
      request->GetBufferBuilder(), FBS::RtpParameters::Type(producer->GetType()));

    request->Accept(FBS::Response::Body::Transport_ProduceResponse, responseOffset);

    // 检查是否需要创建TransportCongestionControlServer或REMB服务器
    const auto& rtpHeaderExtensionIds = producer->GetRtpHeaderExtensionIds();
    const auto& codecs                = producer->GetRtpParameters().codecs;

    // 设置 TransportCongestionControlServer.
    if (!this->tccServer)
    {
     bool createTccServer{ false };
     RTC::BweType bweType;

     // 如果满足以下条件，则使用transport-cc：  
     // - 存在transport-wide-cc-01 RTP头扩展，并且  
     // - codecs RTCP反馈中存在"transport-cc"  
     //  
     //
     // clang-format off
     if (
      rtpHeaderExtensionIds.transportWideCc01 != 0u &&
      std::any_of(
       codecs.begin(), codecs.end(), [](const RTC::RtpCodecParameters& codec)
       {
        return std::any_of(
         codec.rtcpFeedback.begin(), codec.rtcpFeedback.end(), [](const RTC::RtcpFeedback& fb)
         {
          return fb.type == "transport-cc";
         });
       })
     )
     // clang-format on
     {
      MS_DEBUG_TAG(bwe, "enabling TransportCongestionControlServer with transport-cc");

      createTccServer = true;
      bweType         = RTC::BweType::TRANSPORT_CC;
     }
     // 如果满足以下条件，则使用REMB：  
     // - 存在abs-send-time RTP头扩展，并且  
     // - codecs RTCP反馈中存在"remb"  
     //  
     // clang-format off
     else if (
      rtpHeaderExtensionIds.absSendTime != 0u &&
      std::any_of(
       codecs.begin(), codecs.end(), [](const RTC::RtpCodecParameters& codec)
       {
        return std::any_of(
         codec.rtcpFeedback.begin(), codec.rtcpFeedback.end(), [](const RTC::RtcpFeedback& fb)
         {
          return fb.type == "goog-remb";
         });
       })
     )
     // clang-format on
     {
      MS_DEBUG_TAG(bwe, "enabling TransportCongestionControlServer with REMB");

      createTccServer = true;
      bweType         = RTC::BweType::REMB;
     }

     if (createTccServer)
     {
      this->tccServer =
        std::make_shared<RTC::TransportCongestionControlServer>(this, bweType, RTC::MtuSize);

      if (this->maxIncomingBitrate != 0u)
      {
       this->tccServer->SetMaxIncomingBitrate(this->maxIncomingBitrate);
      }

      if (IsConnected())
      {
       this->tccServer->TransportConnected();
      }
     }
    }

    break;
   }


```
