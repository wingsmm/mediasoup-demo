
```cpp

/* Static methods for UV callbacks. */

inline static void onAlloc(uv_handle_t* handle, size_t suggestedSize, uv_buf_t* buf)
{
    auto* socket = static_cast<UdpSocketHandle*>(handle->data);

    if (socket)
    {
    socket->OnUvRecvAlloc(suggestedSize, buf);
    }
}

inline static void onRecv(
  uv_udp_t* handle, ssize_t nread, const uv_buf_t* buf, const struct sockaddr* addr, unsigned int flags)
{
    auto* socket = static_cast<UdpSocketHandle*>(handle->data);

    if (socket)
    {
    socket->OnUvRecv(nread, buf, addr, flags);
    }
}

inline static void onSend(uv_udp_send_t* req, int status)
{
    auto* sendData = static_cast<UdpSocketHandle::UvSendData*>(req->data);
    auto* handle   = req->handle;
    auto* socket   = static_cast<UdpSocketHandle*>(handle->data);
    const auto* cb = sendData->cb;

    if (socket)
    {
        socket->OnUvSend(status, cb);
    }

    // 删除handle指向的uv_udp_t对象.
    delete sendData;
}

inline static void onCloseUdp(uv_handle_t* handle)
{
    delete reinterpret_cast<uv_udp_t*>(handle);
}

/* Instance methods. */

// NOLINTNEXTLINE(cppcoreguidelines-pro-type-member-init)
UdpSocketHandle::UdpSocketHandle(uv_udp_t* uvHandle) : uvHandle(uvHandle)
{
    MS_TRACE();

    this->uvHandle->data = static_cast<void*>(this);

    // NOLINTNEXTLINE(misc-const-correctness)
    int err = uv_udp_recv_start(
    this->uvHandle, static_cast<uv_alloc_cb>(onAlloc), static_cast<uv_udp_recv_cb>(onRecv));

    if (err != 0)
    {
        uv_close(reinterpret_cast<uv_handle_t*>(this->uvHandle), static_cast<uv_close_cb>(onCloseUdp));

        MS_THROW_ERROR("uv_udp_recv_start() failed: %s", uv_strerror(err));
    }

    // 设置本地地址.
    if (!SetLocalAddress())
    {
        uv_close(reinterpret_cast<uv_handle_t*>(this->uvHandle), static_cast<uv_close_cb>(onCloseUdp));

        MS_THROW_ERROR("error setting local IP and port");
    }

    #ifdef MS_LIBURING_SUPPORTED
    err = uv_fileno(reinterpret_cast<uv_handle_t*>(this->uvHandle), std::addressof(this->fd));

    if (err != 0)
    {
        MS_THROW_ERROR("uv_fileno() failed: %s", uv_strerror(err));
    }
    #endif
}


// NOLINTNEXTLINE(readability-convert-member-functions-to-static)
inline void UdpSocketHandle::OnUvRecvAlloc(size_t /*suggestedSize*/, uv_buf_t* buf)
{
    MS_TRACE();

    // Tell UV to write into the static buffer.
    buf->base = reinterpret_cast<char*>(ReadBuffer);
    // Give UV all the buffer space.
    buf->len = ReadBufferSize;
}

inline void UdpSocketHandle::OnUvRecv(
  ssize_t nread, const uv_buf_t* buf, const struct sockaddr* addr, unsigned int flags)
{
    MS_TRACE();

    // 注意：如果没有可读的数据或数据报为空，则忽略.
    if (nread == 0)
    {
        return;
    }

    // 检查标志位.
    if ((flags & UV_UDP_PARTIAL) != 0u)
    {
        MS_ERROR("received datagram was truncated due to insufficient buffer, ignoring it");

        return;
    }

    // 收到数据.
    if (nread > 0)
    {
        // 更新接收到的字节数.
        this->recvBytes += nread;

        // 通知子类.
        UserOnUdpDatagramReceived(reinterpret_cast<uint8_t*>(buf->base), nread, addr);
    }
    // 发生某些错误.
    else
    {
        MS_DEBUG_DEV("read error: %s", uv_strerror(nread));
    }
    }


    void UdpSocket::UserOnUdpDatagramReceived(const uint8_t* data, size_t len, const struct sockaddr* addr)
    {
        MS_TRACE();

        if (!this->listener)
        {
            MS_ERROR("no listener set");

            return;
        }

        // 通知读取器
        this->listener->OnUdpSocketPacketReceived(this, data, len, addr);
    }


```
