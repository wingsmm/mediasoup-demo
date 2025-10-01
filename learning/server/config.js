/**
	重要提示（请阅读此内容）：
	这不是mediasoup的“配置文件”。这是mediasoup-demo应用的配置文件。mediasoup本身是一个服务器端库，
	它不会读取任何“配置文件”。相反，它暴露了一个API。这个demo应用只是从该文件（复制到config.js后）读取设置，
	并在适当时使用这些设置调用mediasoup API。
*/

const os = require("os");

module.exports = {
  // 监听主机名（仅用于gulp live任务）。
  domain: process.env.DOMAIN || "localhost",
  // 信令设置（protoo WebSocket 服务器和 HTTP API 服务器）。
  // https配置
  https: {
    listenIp: "0.0.0.0",
    // 注意：不要更改监听端口（客户端应用假设使用4443端口）。
    listenPort: process.env.PROTOO_LISTEN_PORT || 4443,
    // 注意：设置您自己的有效证书文件。
    // 安全机制，配置密钥
    tls: {
      cert: process.env.HTTPS_CERT_FULLCHAIN || `${__dirname}/certs/server.crt`,
      key: process.env.HTTPS_CERT_PRIVKEY || `${__dirname}/certs/server.key`,
    },
  },
  // mediasoup 设置。
  mediasoup: {
    // 要启动的 mediasoup worker 数量。
    numWorkers: Object.keys(os.cpus()).length,
    // mediasoup Worker 设置。
    // 请参阅 https://mediasoup.org/documentation/v3/mediasoup/api/#WorkerSettings
    workerSettings: {
      dtlsCertificateFile: process.env.WORKER_CERT_FULLCHAIN,
      dtlsPrivateKeyFile: process.env.WORKER_CERT_PRIVKEY,
      // 日志级别
      logLevel: "warn",
      logTags: [
        "info",
        "ice",
        "dtls",
        "rtp",
        "srtp",
        "rtcp",
        "rtx",
        "bwe",
        "score",
        "simulcast",
        "svc",
        "sctp",
      ],
    },
    // mediasoup 的 Router 选项。
    // 请参阅 https://mediasoup.org/documentation/v3/mediasoup/api/#RouterOptions
    routerOptions: {
      mediaCodecs: [
        {
          kind: "audio",
          mimeType: "audio/opus",
          clockRate: 48000,
          channels: 2,
        },
        {
          kind: "video",
          mimeType: "video/VP8",
          clockRate: 90000,
          parameters: {
            "x-google-start-bitrate": 1000,
          },
        },
        {
          kind: "video",
          mimeType: "video/VP9",
          clockRate: 90000,
          parameters: {
            "profile-id": 2,
            "x-google-start-bitrate": 1000,
          },
        },
        {
          kind: "video",
          mimeType: "video/h264",
          clockRate: 90000,
          parameters: {
            "packetization-mode": 1,
            "profile-level-id": "4d0032",
            "level-asymmetry-allowed": 1,
            "x-google-start-bitrate": 1000,
          },
        },
        {
          kind: "video",
          mimeType: "video/h264",
          clockRate: 90000,
          parameters: {
            "packetization-mode": 1,
            "profile-level-id": "42e01f",
            "level-asymmetry-allowed": 1,
            "x-google-start-bitrate": 1000,
          },
        },
      ],
    },

    // mediasoup 的 WebRtcServer 选项，用于 WebRTC 端点（mediasoup-client，libmediasoupclient）。
    // 请参阅 https://mediasoup.org/documentation/v3/mediasoup/api/#WebRtcServerOptions
    // 注意：由于每个 Worker 是一个独立的进程，因此 mediasoup-demo/server/lib/Room.js 会为每个 mediasoup Worker 增加这个端口。

    webRtcServerOptions: {
      listenInfos: [
        {
          protocol: "udp",
          ip: process.env.MEDIASOUP_LISTEN_IP || "0.0.0.0",
          announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP,
          port: 44444,
        },
        {
          protocol: "tcp",
          ip: process.env.MEDIASOUP_LISTEN_IP || "0.0.0.0",
          announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP,
          port: 44444,
        },
      ],
    },
    // mediasoup 的 WebRtcTransport 选项，用于 WebRTC 端点（mediasoup-client, libmediasoupclient）。
    // 请参阅 https://mediasoup.org/documentation/v3/mediasoup/api/#WebRtcTransportOptions
    // webrtc传输选项---浏览器传输协议
    webRtcTransportOptions: {
      // 因为使用了 webRtcServer，所以不需要 listenInfos。
      // 但是，如果传递 MEDIASOUP_USE_WEBRTC_SERVER=false，则会改变这一点。
      listenInfos: [
        {
          protocol: "udp",
          ip: process.env.MEDIASOUP_LISTEN_IP || "0.0.0.0",
          announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP,
          portRange: {
            // 端口信息，流媒体服务器服务很多个客户端，所以需要一个端口池（最小，最大），每个客户端对应一个端口
            min: process.env.MEDIASOUP_MIN_PORT || 40000,
            max: process.env.MEDIASOUP_MAX_PORT || 49999,
          },
        },
        {
          protocol: "tcp",
          ip: process.env.MEDIASOUP_LISTEN_IP || "0.0.0.0",
          announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP,
          portRange: {
            min: process.env.MEDIASOUP_MIN_PORT || 40000,
            max: process.env.MEDIASOUP_MAX_PORT || 49999,
          },
        },
      ],
      initialAvailableOutgoingBitrate: 1000000,
      minimumAvailableOutgoingBitrate: 600000,
      maxSctpMessageSize: 262144,
      // WebRtcTransportOptions 不包含的其他附加选项。
      maxIncomingBitrate: 1500000,
    },
    // mediasoup PlainTransport选项，用于旧版RTP端点（FFmpeg，GStreamer）。
    //  https://mediasoup.org/documentation/v3/mediasoup/api/#PlainTransportOptions
    // 非浏览器---普通RTP传输协议
    plainTransportOptions: {
      listenInfo: {
        protocol: "udp",
        ip: process.env.MEDIASOUP_LISTEN_IP || "0.0.0.0",
        announcedAddress: process.env.MEDIASOUP_ANNOUNCED_IP,
        portRange: {
          min: process.env.MEDIASOUP_MIN_PORT || 40000,
          max: process.env.MEDIASOUP_MAX_PORT || 49999,
        },
      },
      maxSctpMessageSize: 262144,
    },
  },
};
