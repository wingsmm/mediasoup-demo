`Router` 类处理的指令主要包括与路由层相关的操作，特别是与创建、管理和关闭传输（Transports）以及RTP观察者（RtpObservers）有关的功能。以下是整理后的指令列表：

1. **获取路由器状态 (`ROUTER_DUMP`)**:
   - 返回路由器的当前状态信息。

2. **创建 WebRTC 传输 (`ROUTER_CREATE_WEBRTCTRANSPORT`)**:
   - 创建一个新的 WebRTC 传输实例，用于处理 WebRTC 相关的媒体流。

3. **基于 WebRtcServer 创建 WebRTC 传输 (`ROUTER_CREATE_WEBRTCTRANSPORT_WITH_SERVER`)**:
   - 使用指定的 `WebRtcServer` 创建一个新的 WebRTC 传输实例，并获取相关的 ICE 候选者。

4. **创建 Plain 传输 (`ROUTER_CREATE_PLAINTRANSPORT`)**:
   - 创建一个新的 Plain 传输实例，用于处理非 WebRTC 的媒体流或数据。

5. **创建 Pipe 传输 (`ROUTER_CREATE_PIPETRANSPORT`)**:
   - 创建一个新的 Pipe 传输实例，用于在内部处理媒体流或数据。

6. **创建 Direct 传输 (`ROUTER_CREATE_DIRECTTRANSPORT`)**:
   - 创建一个新的 Direct 传输实例，用于直接传输媒体流或数据。

7. **创建活跃说话者观察者 (`ROUTER_CREATE_ACTIVESPEAKEROBSERVER`)**:
   - 创建一个新的活跃说话者观察者实例，用于监控和报告媒体流中的活跃说话者。

8. **创建音频级别观察者 (`ROUTER_CREATE_AUDIOLEVELOBSERVER`)**:
   - 创建一个新的音频级别观察者实例，用于监控和报告媒体流中的音频级别。

9. **关闭传输 (`ROUTER_CLOSE_TRANSPORT`)**:
   - 关闭一个已存在的传输实例，并清理与其相关的生产者和消费者。

10. **关闭 RTP 观察者 (`ROUTER_CLOSE_RTPOBSERVER`)**:
    - 关闭一个已存在的 RTP 观察者实例，并清理与其相关的资源。

这些指令涵盖了路由器在媒体路由和监控方面的主要功能，允许开发者动态地创建和管理媒体传输以及设置相关的观察者来监控媒体流的状态。
