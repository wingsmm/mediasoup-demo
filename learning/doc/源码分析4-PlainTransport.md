
```cpp
void Router::HandleRequest(Channel::ChannelRequest* request)
{
 MS_TRACE();

 switch (request->method)
 {

  case Channel::ChannelRequest::Method::ROUTER_CREATE_PLAINTRANSPORT:
  {
   const auto* body = request->data->body_as<FBS::Router::CreatePlainTransportRequest>();
   auto transportId = body->transportId()->str();

   // This may throw.
   CheckNoTransport(transportId);

   auto* plainTransport =
     new RTC::PlainTransport(this->shared, transportId, this, body->options());

   // Insert into the map.
   this->mapTransports[transportId] = plainTransport;

   MS_DEBUG_DEV("PlainTransport created [transportId:%s]", transportId.c_str());

   auto dumpOffset = plainTransport->FillBuffer(request->GetBufferBuilder());

   request->Accept(FBS::Response::Body::PlainTransport_DumpResponse, dumpOffset);

   break;
  }

 
  default:
  {
   MS_THROW_ERROR("unknown method '%s'", Channel::ChannelRequest::method2String[request->method]);
  }
 }
}

     
    PlainTransport::PlainTransport(RTC::Shared* shared, const std::string& id, RTC::Transport::Listener* listener, const FBS::PlainTransport::PlainTransportOptions* options) : RTC::Transport::Transport(shared, id, listener, options->base())   
    uv_handle_t* PortManager::Bind(Protocol protocol,  std::string& ip, uint16_t minPort, uint16_t maxPort, RTC::Transport::SocketFlags& flags, uint64_t& hash)
    UdpSocket::UdpSocket( Listener* listener, std::string& ip, uint16_t minPort, uint16_t maxPort, RTC::Transport::SocketFlags& flags, uint64_t& portRangeHash): ::UdpSocketHandle::UdpSocketHandle(RTC::PortManager::BindUdp(ip, minPort, maxPort, flags, portRangeHash))
    UdpSocketHandle::UdpSocketHandle(uv_udp_t* uvHandle) : uvHandle(uvHandle)
    inline static void onRecv(uv_udp_t* handle, ssize_t nread, const uv_buf_t* buf, const struct sockaddr* addr, unsigned int flags)
    inline void UdpSocketHandle::OnUvRecv(ssize_t nread, const uv_buf_t* buf, const struct sockaddr* addr, unsigned int flags)
    void UdpSocket::UserOnUdpDatagramReceived(const uint8_t* data, size_t len, const struct sockaddr* addr)
    inline void PlainTransport::OnPacketReceived(RTC::TransportTuple* tuple, const uint8_t* data, size_t len)

```
