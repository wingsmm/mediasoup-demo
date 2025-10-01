function getIPAdress() 
{
	const os = require('os');
	const interfaces = os.networkInterfaces();

	// eslint-disable-next-line guard-for-in
	for (const devName in interfaces) 
	{
		const iface = interfaces[devName];

		for (let i = 0; i < iface.length; i++) 
		{
			const alias = iface[i];

			if (alias.family === 'IPv4' && alias.address !== '127.0.0.1' && !alias.internal) 
			{
				return alias.address;
			}
		}
	}
	
	return null; // 如果没有找到有效的IPv4地址，返回null  
}

function initProcessEnv() 
{
	const ipAddress = getIPAdress();

	if (ipAddress) 
	{
		process.env.MEDIASOUP_LISTEN_IP = ipAddress;
	}
	else 
	{
		// eslint-disable-next-line no-console
		console.warn('No suitable IPv4 address found. MEDIASOUP_LISTEN_IP environment variable not set.');
	}
}

// 立即执行initProcessEnv函数以设置环境变量  
initProcessEnv();

module.exports = initProcessEnv;