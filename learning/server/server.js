#!/usr/bin/env node
/* eslint-disable max-len */

process.title = 'mediasoup-demo-server';								// 启动进程之后，进程的名字
process.env.DEBUG = process.env.DEBUG || '*INFO* *WARN* *ERROR*'; 		// Debug环境变量

/*
	引入config.js，内部定义了一些参数：
	https(证书位置，监听IP、端口）、
	mediasoup（CPU个数，worker进程参数定义如日志级别、端口范围，router：room的概念在C++表示定义了音视频编解码参数）
	webRtcTransport传输（IP地址、端口、输入输出码率）
*/

const config = require('./config');

/* eslint-disable no-console */
console.log('process.env.DEBUG:', process.env.DEBUG);
console.log('config.js:\n%s', JSON.stringify(config, null, '  '));
/* eslint-enable no-console */

const fs = require('fs');
const https = require('https');
const url = require('url');
const protoo = require('protoo-server');
const mediasoup = require('mediasoup');									// mediasoup库
const express = require('express');
const bodyParser = require('body-parser');
const { AwaitQueue } = require('awaitqueue');						// 同步队列
const Logger = require('./lib/Logger');
const utils = require('./lib/utils');
const Room = require('./lib/Room');										// 房间管理
const interactiveServer = require('./lib/interactiveServer');
const interactiveClient = require('./lib/interactiveClient');

const logger = new Logger();

// Async queue to manage rooms.
// @type {AwaitQueue}
const queue = new AwaitQueue();

// Map of Room instances indexed by roomId.
// @type {Map<Number, Room>}
const rooms = new Map();

// HTTPS server.
// @type {https.Server}
let httpsServer;

// Express application.
// @type {Function}
let expressApp;

// Protoo WebSocket server.
// @type {protoo.WebSocketServer}
let protooWebSocketServer;

// mediasoup Workers.
// @type {Array<mediasoup.Worker>}
const mediasoupWorkers = [];											// 数组，存放所有创建的worker进程

// Index of next mediasoup Worker to use.
// @type {Number}
let nextMediasoupWorkerIdx = 0;

run();																	          // 进入run方法，开始执行

async function run()
{
  // 启动interactive server，用于交互
  await interactiveServer(); 

  // 如果环境变量 INTERACTIVE 设置为 'true' 或 '1'，则启动交互式客户端。
  if (process.env.INTERACTIVE === "true" || process.env.INTERACTIVE === "1")
    await interactiveClient(); 

  // 运行指定数量的 mediasoup Worker
  await runMediasoupWorkers(); // 将所有的需要的进程启动

  // 内部创建了expressApp全局变量，在下面创建https服务中使用
  await createExpressApp(); // https业务管理，主要用于broadcast

  // https server运行
  await runHttpsServer();

  // 运行 protoo WebSocket 服务器。
  // 启动websocket，用于处理接受发送信令
  await runProtooWebSocketServer();

  // 每 120 秒记录房间状态。
  setInterval(() => {
    for (const room of rooms.values()) {
      room.logStatus();
    }
  }, 120000);
}

/**
 * 启动配置文件中指定的数量的 mediasoup Workers。
 */
async function runMediasoupWorkers()
{
	const { numWorkers } = config.mediasoup;														// 从配置中获取要启动的进程个数，下面进行循环创建

	logger.info('running %d mediasoup Workers...', numWorkers);

	for (let i = 0; i < numWorkers; ++i)
	{
    const worker = await mediasoup.createWorker(
      // 底层调用fork创建子进程，传入相关参数
      {
        dtlsCertificateFile: config.mediasoup.workerSettings.dtlsCertificateFile,
        dtlsPrivateKeyFile: config.mediasoup.workerSettings.dtlsPrivateKeyFile,
        logLevel: config.mediasoup.workerSettings.logLevel,
        logTags: config.mediasoup.workerSettings.logTags,
        rtcMinPort: Number(config.mediasoup.workerSettings.rtcMinPort),
        rtcMaxPort: Number(config.mediasoup.workerSettings.rtcMaxPort),
      }
    );

    worker.on("died", () =>
      // 每个worker进程，监听一个退出事件
      {
        logger.error(
          "mediasoup Worker died, exiting  in 2 seconds... [pid:%d]",
          worker.pid
        );

        setTimeout(() => process.exit(1), 2000);
      }
    );

    mediasoupWorkers.push(worker); // 将创建完成的worker进程，存放到数组

    // 在这个 Worker 中创建一个 WebRtcServer。
    if (process.env.MEDIASOUP_USE_WEBRTC_SERVER !== "false") {
      // 每个 mediasoup Worker 将运行它自己的 WebRtcServer，因此它们不能共享相同的监听端口。
      // 因此，我们在 config.js 中为每个 Worker 增加这个值。
      const webRtcServerOptions = utils.clone(
        config.mediasoup.webRtcServerOptions
      );
      const portIncrement = mediasoupWorkers.length - 1;

      for (const listenInfo of webRtcServerOptions.listenInfos) {
        listenInfo.port += portIncrement;
      }

      const webRtcServer = await worker.createWebRtcServer(webRtcServerOptions);

      worker.appData.webRtcServer = webRtcServer;
    }

    // 每 X 秒记录 worker 的资源使用情况。
    setInterval(async () => {
      const usage = await worker.getResourceUsage();

      logger.info(
        "mediasoup Worker resource usage [pid:%d]: %o",
        worker.pid,
        usage
      );

      const dump = await worker.dump();

      logger.info("mediasoup Worker dump [pid:%d]: %o", worker.pid, dump);
    }, 120000);
  }
}

/**
 * 创建一个基于 Express 的 API 服务器来管理 Broadcaster 请求。
 */
async function createExpressApp()
{
  logger.info("creating Express app...");

  expressApp = express();

  expressApp.use(bodyParser.json());

  /**
   * 对于每个 API 请求，验证路径中的 roomId 是否匹配一个已存在的房间。
   */
  expressApp.param("roomId", (req, res, next, roomId) => {
    queue
      .push(async () => {
        req.room = await getOrCreateRoom({ roomId, consumerReplicas: 0 });

        next();
      })
      .catch((error) => {
        logger.error(
          "room creation or room joining via broadcaster failed:%o",
          error
        );

        next(error);
      });
  });

  /**
   * API GET 资源，返回房间的 mediasoup Router RTP 功能。
   */
  expressApp.get("/rooms/:roomId", (req, res) => {
    const data = req.room.getRouterRtpCapabilities();

    res.status(200).json(data);
  });

  /**
   * 用于创建 Broadcaster 的 POST API。
   */
  expressApp.post("/rooms/:roomId/broadcasters", async (req, res, next) => {
    const { id, displayName, device, rtpCapabilities } = req.body;

    try {
      const data = await req.room.createBroadcaster({
        id,
        displayName,
        device,
        rtpCapabilities,
      });

      res.status(200).json(data);
    } catch (error) {
      next(error);
    }
  });

  /**
   * 用于删除 Broadcaster 的 DELETE API。
   */
  expressApp.delete(
    "/rooms/:roomId/broadcasters/:broadcasterId",
    (req, res) => {
      const { broadcasterId } = req.params;

      req.room.deleteBroadcaster({ broadcasterId });

      res.status(200).send("broadcaster deleted");
    }
  );

  /**
   * 用于创建一个与 Broadcaster 关联的 mediasoup Transport 的 POST API。
   * 它可以是 PlainTransport 或 WebRtcTransport，具体取决于请求体中的类型参数。
   * 对于 PlainTransport，还有额外的参数。
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports",
    async (req, res, next) => {
      const { broadcasterId } = req.params;
      const { type, rtcpMux, comedia, sctpCapabilities } = req.body;

      try {
        const data = await req.room.createBroadcasterTransport({
          broadcasterId,
          type,
          rtcpMux,
          comedia,
          sctpCapabilities,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 用于连接属于 Broadcaster 的 Transport 的 POST API。
   * 如果 PlainTransport 是在将 comedia 选项设置为 true 的情况下创建的，则不需要此 API。
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports/:transportId/connect",
    async (req, res, next) => {
      const { broadcasterId, transportId } = req.params;
      const { dtlsParameters } = req.body;

      try {
        const data = await req.room.connectBroadcasterTransport({
          broadcasterId,
          transportId,
          dtlsParameters,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 用于创建与 Broadcaster 关联的 mediasoup Producer 的 POST API。
   * Producer 必须创建的确切 Transport 将在 URL 路径中指示。
   * 请求体参数包括 Producer 的 kind 和 rtpParameters。
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports/:transportId/producers",
    async (req, res, next) => {
      const { broadcasterId, transportId } = req.params;
      const { kind, rtpParameters } = req.body;

      try {
        const data = await req.room.createBroadcasterProducer({
          broadcasterId,
          transportId,
          kind,
          rtpParameters,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 用于创建与 Broadcaster 关联的 mediasoup Consumer 的 POST API。
   * Consumer 必须创建的确切 Transport 将在 URL 路径中指示。
   * 查询参数必须包含要消费的目标 producerId。
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports/:transportId/consume",
    async (req, res, next) => {
      const { broadcasterId, transportId } = req.params;
      const { producerId } = req.query;

      try {
        const data = await req.room.createBroadcasterConsumer({
          broadcasterId,
          transportId,
          producerId,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 用于创建与 Broadcaster 关联的 mediasoup DataConsumer 的 POST API。
   * TDataConsumer 必须创建的确切 Transport 将在 URL 路径中指示。
   * 查询体必须包含要消费的目标 producerId。
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports/:transportId/consume/data",
    async (req, res, next) => {
      const { broadcasterId, transportId } = req.params;
      const { dataProducerId } = req.body;

      try {
        const data = await req.room.createBroadcasterDataConsumer({
          broadcasterId,
          transportId,
          dataProducerId,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 用于创建与 Broadcaster 关联的 mediasoup DataProducer 的 POST API。
   * DataProducer 必须创建的确切 Transport 将在 URL 路径中指示
   */
  expressApp.post(
    "/rooms/:roomId/broadcasters/:broadcasterId/transports/:transportId/produce/data",
    async (req, res, next) => {
      const { broadcasterId, transportId } = req.params;
      const { label, protocol, sctpStreamParameters, appData } = req.body;

      try {
        const data = await req.room.createBroadcasterDataProducer({
          broadcasterId,
          transportId,
          label,
          protocol,
          sctpStreamParameters,
          appData,
        });

        res.status(200).json(data);
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * 错误处理函数。
   */
  expressApp.use((error, req, res, next) => {
    if (error) {
      logger.warn("Express app %s", String(error));

      error.status = error.status || (error.name === "TypeError" ? 400 : 500);

      res.statusMessage = error.message;
      res.status(error.status).send(String(error));
    } else {
      next();
    }
  });
}

/**
 * 创建一个 Node.js HTTPS 服务器。
 * 它在配置文件中给定的 IP 和端口上监听，并重用 Express 应用作为请求监听器。
 */
async function runHttpsServer()
{
  logger.info("running an HTTPS server...");

  //  用于 protoo WebSocket 服务器的 HTTPS 服务器。
  const tls = {
    cert: fs.readFileSync(config.https.tls.cert),
    key: fs.readFileSync(config.https.tls.key),
  };

  // 传入证书和expressApp，创建https服务，存放在全局变量中，在后面使用websocket时使用
  httpsServer = https.createServer(tls, expressApp);

  // 进行监听端口
  await new Promise((resolve) => {
    httpsServer.listen(
      Number(config.https.listenPort),
      config.https.listenIp,
      resolve
    );
  });
}

/**
 * 创建一个 protoo WebSocketServer 以允许浏览器建立 WebSocket 连接。
 */
async function runProtooWebSocketServer()
{
  logger.info("running protoo WebSocketServer...");

  // 创建 protoo WebSocket 服务器。
  // 创建websocket对象，依赖于前面创建的httpsServer
  protooWebSocketServer = new protoo.WebSocketServer(httpsServer, {
    maxReceivedFrameSize: 960000, // 960 KBytes.
    maxReceivedMessageSize: 960000,
    fragmentOutgoingMessages: true,
    fragmentationThreshold: 960000,
  });

  // 处理来自客户端的连接。
  // 侦听connectionrequest事件，处理请求
  protooWebSocketServer.on("connectionrequest", (info, accept, reject) => {
    //  客户端在 URL 查询中指定 roomId 和 peerId。
    const u = url.parse(info.request.url, true);
    const roomId = u.query["roomId"];
    const peerId = u.query["peerId"];

    if (!roomId || !peerId) {
      reject(400, "Connection request without roomId and/or peerId");

      return;
    }

    let consumerReplicas = Number(u.query["consumerReplicas"]);

    if (isNaN(consumerReplicas)) {
      consumerReplicas = 0;
    }

    logger.info(
      "protoo connection request [roomId:%s, peerId:%s, address:%s, origin:%s]",
      roomId,
      peerId,
      info.socket.remoteAddress,
      info.origin
    );

    // 将此代码序列化到队列中，以避免两个对等端同时用相同的 roomId 连接时创建两个具有相同 roomId 的独立房间。
    // 放入同步队列，防止冲突
    queue
      .push(async () => {
        // 如果是第一个用户，则创建房间，不然就加入房间
        const room = await getOrCreateRoom({ roomId, consumerReplicas });

        // 接受 protoo WebSocket 连接。
        const protooWebSocketTransport = accept();
        
		    // 各种消息处理，后面分析Room.js会分析这个方法
        room.handleProtooConnection({ peerId, protooWebSocketTransport });
      })
      .catch((error) => {
        logger.error("room creation or room joining failed:%o", error);

        reject(error);
      });
  });
}

/**
 * 获取下一个 mediasoup Worker。
 */
function getMediasoupWorker()
{
	const worker = mediasoupWorkers[nextMediasoupWorkerIdx];

	if (++nextMediasoupWorkerIdx === mediasoupWorkers.length)
		nextMediasoupWorkerIdx = 0;

	return worker;
}

/**
 * 获取一个 Room 实例（如果不存在则创建一个）。
 */
async function getOrCreateRoom({ roomId, consumerReplicas })
{
  let room = rooms.get(roomId);

  // 如果 Room 不存在，则创建一个新的。
  if (!room) {
    logger.info("creating a new Room [roomId:%s]", roomId);
    // 轮询出一个worker，在该worker上创建一个房间
    const mediasoupWorker = getMediasoupWorker();

    room = await Room.create({ mediasoupWorker, roomId, consumerReplicas });

    rooms.set(roomId, room);
    room.on("close", () => rooms.delete(roomId));
  }

  return room;
}
