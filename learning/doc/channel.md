
```cpp

// ChannelRequestMethod.hpp  
# ifndef CHANNEL_REQUEST_METHOD_HPP  
# define CHANNEL_REQUEST_METHOD_HPP  
  
# include <string>  
  
// 定义命令枚举类  
enum class ChannelRequestMethod {  
    // 工作线程相关命令  
    WORKER_CLOSE,                       // 关闭工作线程  
    WORKER_DUMP,                        // 获取工作线程状态  
    WORKER_GET_RESOURCE_USAGE,          // 获取工作线程资源使用情况  
    WORKER_UPDATE_SETTINGS,             // 更新工作线程设置  
    WORKER_CREATE_WEBRTCSERVER,         // 创建WebRTC服务器  
    WORKER_CREATE_ROUTER,               // 创建路由器  
    WORKER_CLOSE_WEBRTCSERVER,          // 关闭WebRTC服务器  
    WORKER_CLOSE_ROUTER,                // 关闭路由器  
  
    // WebRTC服务器相关命令  
    WEBRTCSERVER_DUMP,                  // 获取WebRTC服务器状态  
  
    // 路由器相关命令  
    ROUTER_DUMP,                        // 获取路由器状态  
    ROUTER_CREATE_WEBRTCTRANSPORT,      // 创建WebRTC传输  
    ROUTER_CREATE_WEBRTCTRANSPORT_WITH_SERVER, // 使用指定的WebRTC服务器创建WebRTC传输  
    ROUTER_CREATE_PLAINTRANSPORT,       // 创建Plain传输  
    ROUTER_CREATE_PIPETRANSPORT,        // 创建Pipe传输  
    ROUTER_CREATE_DIRECTTRANSPORT,      // 创建Direct传输  
    ROUTER_CLOSE_TRANSPORT,             // 关闭传输  
    ROUTER_CREATE_ACTIVESPEAKEROBSERVER, // 创建活跃说话者观察者  
    ROUTER_CREATE_AUDIOLEVELOBSERVER,   // 创建音频级别观察者  
    ROUTER_CLOSE_RTPOBSERVER,           // 关闭RTP观察者  
  
    // 传输相关命令  
    TRANSPORT_DUMP,                     // 获取传输状态  
    TRANSPORT_GET_STATS,                // 获取传输统计信息  
    TRANSPORT_CONNECT,                  // 连接传输  
    TRANSPORT_SET_MAX_INCOMING_BITRATE, // 设置最大入站比特率  
    TRANSPORT_SET_MAX_OUTGOING_BITRATE, // 设置最大出站比特率  
    TRANSPORT_SET_MIN_OUTGOING_BITRATE, // 设置最小出站比特率  
    TRANSPORT_RESTART_ICE,              // 重启ICE  
    TRANSPORT_PRODUCE,                  // 在传输上产生媒体流  
    TRANSPORT_PRODUCE_DATA,             // 在传输上产生数据  
    TRANSPORT_CONSUME,                  // 在传输上消费媒体流  
    TRANSPORT_CONSUME_DATA,             // 在传输上消费数据  
    TRANSPORT_ENABLE_TRACE_EVENT,       // 启用跟踪事件  
    TRANSPORT_CLOSE_PRODUCER,           // 关闭生产者  
    TRANSPORT_CLOSE_CONSUMER,           // 关闭消费者  
    TRANSPORT_CLOSE_DATAPRODUCER,       // 关闭数据生产者  
    TRANSPORT_CLOSE_DATACONSUMER,       // 关闭数据消费者  
  
    // 特定传输类型命令  
    PLAINTRANSPORT_CONNECT,             // 连接Plain传输  
    PIPETRANSPORT_CONNECT,              // 连接Pipe传输  
    WEBRTCTRANSPORT_CONNECT,            // 连接WebRTC传输  
  
    // 生产者相关命令  
    PRODUCER_DUMP,                      // 获取生产者状态  
    PRODUCER_GET_STATS,                // 获取生产者统计信息  
    PRODUCER_PAUSE,                     // 暂停生产者  
    PRODUCER_RESUME,                    // 恢复生产者  
    PRODUCER_ENABLE_TRACE_EVENT,        // 启用生产者的跟踪事件  
  
    // 消费者相关命令  
    CONSUMER_DUMP,                      // 获取消费者状态  
    CONSUMER_GET_STATS,                // 获取消费者统计信息  
    CONSUMER_PAUSE,                     // 暂停消费者  
    CONSUMER_RESUME,                    // 恢复消费者  
    CONSUMER_SET_PREFERRED_LAYERS,      // 设置消费者的首选层  
    CONSUMER_SET_PRIORITY,              // 设置消费者优先级  
    CONSUMER_REQUEST_KEY_FRAME,         // 请求关键帧  
    CONSUMER_ENABLE_TRACE_EVENT,        // 启用消费者的跟踪事件  
  
    // 数据生产者相关命令  
    DATAPRODUCER_DUMP,                  // 获取数据生产者状态  
    DATAPRODUCER_GET_STATS,            // 获取数据生产者统计信息  
    DATAPRODUCER_PAUSE,                 // 暂停数据生产者  
    DATAPRODUCER_RESUME,                // 恢复数据生产者  
  
    // 数据消费者相关命令  
    DATACONSUMER_DUMP,                  // 获取数据消费者状态  
    DATACONSUMER_GET_STATS,            // 获取数据消费者统计信息  
    DATACONSUMER_PAUSE,                 // 暂停数据消费者  
    DATACONSUMER_RESUME,                // 恢复数据消费者  
    DATACONSUMER_GET_BUFFERED_AMOUNT,   // 获取数据消费者的缓冲量  
    DATACONSUMER_SET_BUFFERED_AMOUNT_LOW_THRESHOLD, // 设置数据消费者缓冲量低阈值  
    DATACONSUMER_SEND,                  // 在数据消费者上发送数据  
    DATACONSUMER_SET_SUBCHANNELS,       // 设置数据消费者的子通道  
    DATACONSUMER_ADD_SUBCHANNEL,        // 在数据消费者上添加子通道  
    DATACONSUMER_REMOVE_SUBCHANNEL,     // 从数据消费者上移除子通道  
  
    // RTP观察者相关命令  
    RTPOBSERVER_PAUSE,                  // 暂停RTP观察者  
    RTPOBSERVER_RESUME,                 // 恢复RTP观察者  
    RTPOBSERVER_ADD_PRODUCER,           // 向RTP观察者添加生产者  
    RTPOBSERVER_REMOVE_PRODUCER,        // 从RTP观察者移除生产者  
  
    // 枚举结束标记（通常不需要，但可用于调试或迭代）  
    METHOD_COUNT  
};  
  
# endif // CHANNEL_REQUEST_METHOD_HPP

```
