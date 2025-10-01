**Mediasoup源码分析（十六）：为何不需要单独部署STUN服务器**

内容概括如下：

1. **STUN介绍**：
   - STUN（Simple Traversal of UDP over NATs）是一个网络协议，用于帮助客户端获取其公共IP地址和端口信息，通常通过发送binding request到STUN服务器并接收其返回的binding response实现。

2. **流媒体服务器与STUN**：
   - 流媒体服务器（如mediasoup）通常部署在公网环境中，因此它们本身就具有公共IP地址，无需通过STUN服务器来探测自己的公共IP。
   - 服务端可以直接在SDP（Session Description Protocol）的candidate中提供自己的信息，并发送给客户端。客户端收到服务器IP后，发送binding request进行连通性测试，服务端则被动响应该请求。

3. **ice-lite与full ice**：
   - ice-full要求双方进行完整的连通性检查流程。
   - ice-lite则是一种轻量级的模式，当与full ice互通时，只需full ice一方进行连通性检查，lite一方只需回应response消息。对于部署在公网的设备，ice-lite更为常用。
   - mediasoup和srs本身实现了ice-lite，因此无需单独部署STUN服务器。而licode和janus等支持full ice的系统可能需要单独部署STUN服务器。

4. **STUN抓包**：
   - 文章还提到了STUN抓包时，XOR-MAPPED-ADDRESS属性通常携带IP信息。

由于流媒体服务器（如mediasoup）本身部署在公网环境中，且实现了ice-lite协议，因此无需单独部署STUN服务器来进行外网探测和连通性测试。
