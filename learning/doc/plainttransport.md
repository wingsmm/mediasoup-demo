
```cpp

 void Router::HandleRequest(Channel::ChannelRequest* request)
 {
  MS_TRACE();

  switch (request->method)
  {
        case Channel::ChannelRequest::Method::ROUTER_CREATE_PLAINTRANSPORT:
        {
            // 从请求中获取创建PlainTransport的参数
            const auto* body = request->data->body_as<FBS::Router::CreatePlainTransportRequest>();
            // 获取传输ID 
            auto transportId = body->transportId()->str();

            // This may throw.
            // 检查是否存在相同的transportId，避免重复创建
            CheckNoTransport(transportId);
            // 创建一个新的PlainTransport实例
            auto* plainTransport =
            new RTC::PlainTransport(this->shared, transportId, this, body->options());

            // 将新创建的PlainTransport实例添加到map中，方便后续查找和管理  
            this->mapTransports[transportId] = plainTransport;
            // 输出调试信息，表示PlainTransport已经创建 
            MS_DEBUG_DEV("PlainTransport created [transportId:%s]", transportId.c_str());

            auto dumpOffset = plainTransport->FillBuffer(request->GetBufferBuilder());
            // 接受请求，并返回PlainTransport的信息作为响应 
            request->Accept(FBS::Response::Body::PlainTransport_DumpResponse, dumpOffset);

            break;
        }

        default:
        {
            MS_THROW_ERROR("unknown method '%s'", Channel::ChannelRequest::method2String[request->method]);
        }
  }
}

```

```cpp
namespace RTC
{
    PlainTransport::PlainTransport(
    RTC::Shared* shared,             // RTC共享实例
    const std::string& id,            // 传输实例的ID
    RTC::Transport::Listener* listener,         // 传输监听器
    const FBS::PlainTransport::PlainTransportOptions* options)   // FlatBuffers序列化选项
    : RTC::Transport::Transport(shared, id, listener, options->base()) // 调用基类构造函数
    {
        MS_TRACE();
        // 检查监听协议是否为UDP，如果不是则抛出类型错误异常
        if (options->listenInfo()->protocol() != FBS::Transport::Protocol::UDP)
        {
            MS_THROW_TYPE_ERROR("unsupported listen protocol");
        }
        // 初始化本地监听信息
        this->listenInfo.ip.assign(options->listenInfo()->ip()->str());
        
        // 标准化IP地址，可能会抛出异常  
        // This may throw.
        Utils::IP::NormalizeIp(this->listenInfo.ip);
        // 如果提供了已公告地址，则使用它
        if (flatbuffers::IsFieldPresent(
                options->listenInfo(), FBS::Transport::ListenInfo::VT_ANNOUNCEDADDRESS))
        {
            this->listenInfo.announcedAddress.assign(options->listenInfo()->announcedAddress()->str());
        }
        // 监听端口及端口范围 
        this->listenInfo.port               = options->listenInfo()->port();
        this->listenInfo.portRange.min      = options->listenInfo()->portRange()->min();
        this->listenInfo.portRange.max      = options->listenInfo()->portRange()->max();

        // 发送和接收缓冲区大小
        this->listenInfo.sendBufferSize     = options->listenInfo()->sendBufferSize();
        this->listenInfo.recvBufferSize     = options->listenInfo()->recvBufferSize();

        // 监听标志位（如IPv6仅模式，UDP端口重用等）
        this->listenInfo.flags.ipv6Only     = options->listenInfo()->flags()->ipv6Only();
        this->listenInfo.flags.udpReusePort = options->listenInfo()->flags()->udpReusePort();
        // RTCP复用标志位
        this->rtcpMux = options->rtcpMux();
        // 是否启用Comedia（通常与STUN/TURN服务器相关） 
        this->comedia = options->comedia();

        // 如果 rtcpMux 为 true，则不需要单独配置 RTCP 的监听信息，因为 RTP 和 RTCP 将复用同一个 UDP 端口
        if (!this->rtcpMux)
        { // 检查是否提供了 RTCP 监听信息（rtcpListenInfo） 
        // FlatBuffers 中的 IsFieldPresent 函数用于检查序列化后的数据结构中是否包含某个字段
        if (flatbuffers::IsFieldPresent(
                options, FBS::PlainTransport::PlainTransportOptions::VT_RTCPLISTENINFO))
        {
            // 如果提供了 RTCP 监听信息，则进行 RTCP 监听配置  
                    // 这里会获取 RTCP 监听的 IP 地址、端口、端口范围、缓冲区大小等信息  
                        // 并将这些信息设置到 rtcpListenInfo 结构体中  
            
            if (options->rtcpListenInfo()->protocol() != FBS::Transport::Protocol::UDP)
            {
                MS_THROW_TYPE_ERROR("unsupported RTCP listen protocol");
            }

            this->rtcpListenInfo.ip.assign(options->rtcpListenInfo()->ip()->str());

            // This may throw.
            Utils::IP::NormalizeIp(this->rtcpListenInfo.ip);

            if (flatbuffers::IsFieldPresent(
                options->rtcpListenInfo(), FBS::Transport::ListenInfo::VT_ANNOUNCEDADDRESS))
            {
                this->rtcpListenInfo.announcedAddress.assign(
                options->rtcpListenInfo()->announcedAddress()->str());
            }

            this->rtcpListenInfo.port           = options->rtcpListenInfo()->port();
            this->rtcpListenInfo.portRange.min  = options->rtcpListenInfo()->portRange()->min();
            this->rtcpListenInfo.portRange.max  = options->rtcpListenInfo()->portRange()->max();
            this->rtcpListenInfo.sendBufferSize = options->rtcpListenInfo()->sendBufferSize();
            this->rtcpListenInfo.recvBufferSize = options->rtcpListenInfo()->recvBufferSize();
            this->rtcpListenInfo.flags.ipv6Only = options->rtcpListenInfo()->flags()->ipv6Only();
            this->rtcpListenInfo.flags.udpReusePort = options->rtcpListenInfo()->flags()->udpReusePort();
        }
        // If rtcpListenInfo is not given, just clone listenInfo.
        // 如果未提供RTCP监听信息，则克隆监听信息作为RTCP监听信息
        else
        {
            this->rtcpListenInfo = this->listenInfo;
        }
        }
        // 如果启用了SRTP加密
        if (options->enableSrtp())
        {
            // 检查是否提供了SRTP加密套件，如果没有则抛出类型错误异常 
            if (!options->srtpCryptoSuite().has_value())
            {
                MS_THROW_TYPE_ERROR("missing srtpCryptoSuite");
            }

            // NOTE: 在后续的connect()方法中，SRTP加密套件可能会发生变化  
            // 根据提供的SRTP加密套件设置SRTP主密钥长度  
            // SRTP主密钥长度是根据加密套件来确定的  
            this->srtpCryptoSuite = SrtpSession::CryptoSuiteFromFbs(options->srtpCryptoSuite().value());
            // 根据设置的SRTP加密套件来决定SRTP主密钥的长度
            switch (this->srtpCryptoSuite)
            {
                case RTC::SrtpSession::CryptoSuite::AEAD_AES_256_GCM:
                {
                    // 对于AEAD_AES_256_GCM加密套件，设置相应的主密钥长度
                    this->srtpMasterLength = SrtpAesGcm256MasterLength;

                    break;
                }

                case RTC::SrtpSession::CryptoSuite::AEAD_AES_128_GCM:
                {
                    // 对于AEAD_AES_128_GCM加密套件，设置相应的主密钥长度
                    this->srtpMasterLength = SrtpAesGcm128MasterLength;

                    break;
                }

                case RTC::SrtpSession::CryptoSuite::AES_CM_128_HMAC_SHA1_80:
                case RTC::SrtpSession::CryptoSuite::AES_CM_128_HMAC_SHA1_32:
                {
                    // 对于AES_CM_128_HMAC_SHA1_80和AES_CM_128_HMAC_SHA1_32加密套件，设置相同的主密钥长度 
                    this->srtpMasterLength = SrtpMasterLength;

                    break;
                }

                default:
                {
                    // 如果加密套件未知，则终止程序运行
                    MS_ABORT("unknown SRTP crypto suite");
                }
            }
            // 生成指定长度的随机SRTP主密钥
            this->srtpKey       = Utils::Crypto::GetRandomString(this->srtpMasterLength);
            // 将生成的SRTP主密钥进行Base64编码，以便后续传输或存储  
            this->srtpKeyBase64 = Utils::String::Base64Encode(this->srtpKey);
        }

        try
        {
            // 尝试创建 UDP 套接字用于 RTP 传输  
            // 首先检查是否指定了端口范围
            if (this->listenInfo.portRange.min != 0 && this->listenInfo.portRange.max != 0)
            {
                uint64_t portRangeHash{ 0u };
                // 创建 UDP 套接字，使用指定的 IP 地址、端口范围、标志位和端口范围哈希值 
                this->udpSocket = new RTC::UdpSocket(
                this,
                this->listenInfo.ip,
                this->listenInfo.portRange.min,
                this->listenInfo.portRange.max,
                this->listenInfo.flags,
                portRangeHash);
            }
            // 如果只指定了单一端口而没有指定端口范围
            else if (this->listenInfo.port != 0)
            {
                // 创建 UDP 套接字，使用指定的 IP 地址、端口和标志位
                this->udpSocket = new RTC::UdpSocket(
                this, this->listenInfo.ip, this->listenInfo.port, this->listenInfo.flags);
            }
            // 如果没有指定端口或端口范围（这是临时允许的做法，未来可能会抛出异常）  
                // NOTE: 这是为了暂时允许已弃用的工作进程端口范围用法。  
                // 在未来，应该要求提供 |port| 或 |portRange|。 
            else
            {
                // 初始化端口范围哈希值
                uint64_t portRangeHash{ 0u };
                // 使用默认的工作进程最小和最大端口范围创建 UDP 套接字
                this->udpSocket = new RTC::UdpSocket(
                this,
                this->listenInfo.ip,
                Settings::configuration.rtcMinPort,
                Settings::configuration.rtcMaxPort,
                this->listenInfo.flags,
                portRangeHash);
            }
                // 如果指定了发送缓冲区大小，则设置 UDP 套接字的发送缓冲区大小  
                // NOTE: 这可能会抛出异常
            if (this->listenInfo.sendBufferSize != 0)
            {
                this->udpSocket->SetSendBufferSize(this->listenInfo.sendBufferSize);
            }
            // 如果指定了接收缓冲区大小，则设置 UDP 套接字的接收缓冲区大小  
                // NOTE: 这可能会抛出异常（例如，如果请求的大小不受支持）
            if (this->listenInfo.recvBufferSize != 0)
            {
                this->udpSocket->SetRecvBufferSize(this->listenInfo.recvBufferSize);
            }
            // 如果未启用 RTCP 复用（rtcpMux 为 false）
            if (!this->rtcpMux)
            {
                // 为 RTCP 创建 UDP 套接字（逻辑与 RTP 类似）
                if (this->rtcpListenInfo.portRange.min != 0 && this->rtcpListenInfo.portRange.max != 0)
                {
                    uint64_t portRangeHash{ 0u };

                    this->rtcpUdpSocket = new RTC::UdpSocket(
                    this,
                    this->rtcpListenInfo.ip,
                    this->rtcpListenInfo.portRange.min,
                    this->rtcpListenInfo.portRange.max,
                    this->rtcpListenInfo.flags,
                    portRangeHash);
                }
                else if (this->rtcpListenInfo.port != 0)
                {
                    this->rtcpUdpSocket = new RTC::UdpSocket(
                    this, this->rtcpListenInfo.ip, this->rtcpListenInfo.port, this->rtcpListenInfo.flags);
                }
                // 注意：这是为了暂时允许已弃用的工作进程端口范围用法。
                // 在未来，这应该会抛出异常，因为将需要指定 |port| 或 |portRange|。
                else
                {
                    uint64_t portRangeHash{ 0u };

                    this->rtcpUdpSocket = new RTC::UdpSocket(
                    this,
                    this->rtcpListenInfo.ip,
                    Settings::configuration.rtcMinPort,
                    Settings::configuration.rtcMaxPort,
                    this->rtcpListenInfo.flags,
                    portRangeHash);
                }
                // 设置 RTCP UDP 套接字的发送和接收缓冲区大小
                if (this->rtcpListenInfo.sendBufferSize != 0)
                {
                    // NOTE: This may throw.
                    this->rtcpUdpSocket->SetSendBufferSize(this->rtcpListenInfo.sendBufferSize);
                }

                if (this->rtcpListenInfo.recvBufferSize != 0)
                {
                    // NOTE: This may throw.
                    this->rtcpUdpSocket->SetRecvBufferSize(this->rtcpListenInfo.recvBufferSize);
                }
            }
                // 注册通道消息处理器，以便 PlainTransport 可以处理来自 Channel 的请求和通知  
                // NOTE: 这可能会抛出异常（例如，如果注册失败）
            this->shared->channelMessageRegistrator->RegisterHandler(
                this->id,
                /*channelRequestHandler*/ this,
                /*channelNotificationHandler*/ this);
        }
        catch (const MediaSoupError& error)
        {
            // 如果在创建套接字或注册处理器时发生异常，则清理已创建的套接字并重新抛出异常 
            delete this->udpSocket;
            this->udpSocket = nullptr;

            delete this->rtcpUdpSocket;
            this->rtcpUdpSocket = nullptr;

            throw;
        }
    }
}

```

```cpp

namespace RTC
{
    /* Instance methods. */
    // RTC::UdpSocket的构造函数，用于绑定IP地址和端口
    UdpSocket::UdpSocket(
    Listener* listener, std::string& ip, uint16_t port, RTC::Transport::SocketFlags& flags)
    : // This may throw.
        // 调用PortManager的BindUdp方法绑定端口，并传递给UdpSocketHandle的构造函数
        ::UdpSocketHandle::UdpSocketHandle(RTC::PortManager::BindUdp(ip, port, flags)),
        listener(listener), fixedPort(true)
    {
        MS_TRACE();
    }

    UdpSocket::UdpSocket(
    Listener* listener,
    std::string& ip,
    uint16_t minPort,
    uint16_t maxPort,
    RTC::Transport::SocketFlags& flags,
    uint64_t& portRangeHash)
    : // This may throw.
        // 调用PortManager的BindUdp方法在指定范围内绑定端口，并传递给UdpSocketHandle的构造函数
        ::UdpSocketHandle::UdpSocketHandle(
        RTC::PortManager::BindUdp(ip, minPort, maxPort, flags, portRangeHash)),
        listener(listener), fixedPort(false)
    {
        MS_TRACE();

        this->portRangeHash = portRangeHash;
    }
}

```

```cpp

namespace RTC
{
    /* Class variables. */

    thread_local absl::flat_hash_map<uint64_t, PortManager::PortRange> PortManager::mapPortRanges;

    /* Class methods. */

    uv_handle_t* PortManager::Bind(
    Protocol protocol, std::string& ip, uint16_t port, RTC::Transport::SocketFlags& flags)
    {
        MS_TRACE();

        // 首先规范化IP地址。如果IP地址无效，可能会抛出异常。  
        Utils::IP::NormalizeIp(ip);

        int err;
        const int family = Utils::IP::GetFamily(ip);
        struct sockaddr_storage bindAddr
        {
        };
        uv_handle_t* uvHandle{ nullptr };
        std::string protocolStr;
        const uint8_t bitFlags = ConvertSocketFlags(flags, protocol, family);

        switch (protocol)
        {
        case Protocol::UDP:
        {
            protocolStr.assign("udp");

            break;
        }

        case Protocol::TCP:
        {
            protocolStr.assign("tcp");

            break;
        }
        }

        switch (family)
        {
        case AF_INET:
        {
            err = uv_ip4_addr(ip.c_str(), 0, reinterpret_cast<struct sockaddr_in*>(&bindAddr));

            if (err != 0)
            {
            MS_THROW_ERROR("uv_ip4_addr() failed: %s", uv_strerror(err));
            }

            break;
        }

        case AF_INET6:
        {
            err = uv_ip6_addr(ip.c_str(), 0, reinterpret_cast<struct sockaddr_in6*>(&bindAddr));

            if (err != 0)
            {
            MS_THROW_ERROR("uv_ip6_addr() failed: %s", uv_strerror(err));
            }

            break;
        }

        // This cannot happen.
        default:
        {
            MS_THROW_ERROR("unknown IP family");
        }
        }

        // 将端口设置到sockaddr结构体中。
        switch (family)
        {
        case AF_INET:
        {
            (reinterpret_cast<struct sockaddr_in*>(&bindAddr))->sin_port = htons(port);

            break;
        }

        case AF_INET6:
        {
            (reinterpret_cast<struct sockaddr_in6*>(&bindAddr))->sin6_port = htons(port);

            break;
        }
        }

        // 尝试绑定。
        switch (protocol)
        {
        case Protocol::UDP:
        {
            uvHandle = reinterpret_cast<uv_handle_t*>(new uv_udp_t());
            err      = uv_udp_init_ex(
                DepLibUV::GetLoop(), reinterpret_cast<uv_udp_t*>(uvHandle), UV_UDP_RECVMMSG);

            break;
        }

        case Protocol::TCP:
        {
            uvHandle = reinterpret_cast<uv_handle_t*>(new uv_tcp_t());
            err      = uv_tcp_init(DepLibUV::GetLoop(), reinterpret_cast<uv_tcp_t*>(uvHandle));

            break;
        }
        }

        if (err != 0)
        {
        switch (protocol)
        {
            case Protocol::UDP:
            {
            delete reinterpret_cast<uv_udp_t*>(uvHandle);

            MS_THROW_ERROR("uv_udp_init_ex() failed: %s", uv_strerror(err));

            break;
            }

            case Protocol::TCP:
            {
            delete reinterpret_cast<uv_tcp_t*>(uvHandle);

            MS_THROW_ERROR("uv_tcp_init() failed: %s", uv_strerror(err));

            break;
            }
        }
        }

        switch (protocol)
        {
        case Protocol::UDP:
        {
            err = uv_udp_bind(
            reinterpret_cast<uv_udp_t*>(uvHandle),
            reinterpret_cast<const struct sockaddr*>(&bindAddr),
            bitFlags);

            if (err != 0)
            {
            // 如果绑定失败，关闭句柄并检查原因。  
            uv_close(reinterpret_cast<uv_handle_t*>(uvHandle), static_cast<uv_close_cb>(onCloseUdp));

            MS_THROW_ERROR(
            "uv_udp_bind() failed [protocol:%s, ip:'%s', port:%" PRIu16 "]: %s",
            protocolStr.c_str(),
            ip.c_str(),
            port,
            uv_strerror(err));
            }

            break;
        }

        case Protocol::TCP:
        {
            err = uv_tcp_bind(
            reinterpret_cast<uv_tcp_t*>(uvHandle),
            reinterpret_cast<const struct sockaddr*>(&bindAddr),
            bitFlags);

            if (err != 0)
            {
            // 如果绑定失败，关闭句柄并检查原因。
            uv_close(reinterpret_cast<uv_handle_t*>(uvHandle), static_cast<uv_close_cb>(onCloseTcp));

            MS_THROW_ERROR(
            "uv_tcp_bind() failed [protocol:%s, ip:'%s', port:%" PRIu16 "]: %s",
            protocolStr.c_str(),
            ip.c_str(),
            port,
            uv_strerror(err));
            }

            // uv_tcp_bind() 可能成功，但后续 uv_listen() 可能失败，因此进行双重检查。  

            err = uv_listen(
            reinterpret_cast<uv_stream_t*>(uvHandle),
            256,
            static_cast<uv_connection_cb>(onFakeConnection));

            if (err != 0)
            {
            // 如果监听失败，关闭句柄并检查原因。
            uv_close(reinterpret_cast<uv_handle_t*>(uvHandle), static_cast<uv_close_cb>(onCloseTcp));

            MS_THROW_ERROR(
            "uv_listen() failed [protocol:%s, ip:'%s', port:%" PRIu16 "]: %s",
            protocolStr.c_str(),
            ip.c_str(),
            port,
            uv_strerror(err));
            }

            break;
        }
        }

        MS_DEBUG_DEV(
            "bind succeeded [protocol:%s, ip:'%s', port:%" PRIu16 "]", protocolStr.c_str(), ip.c_str(), port);

        return static_cast<uv_handle_t*>(uvHandle);
        }
}

```
