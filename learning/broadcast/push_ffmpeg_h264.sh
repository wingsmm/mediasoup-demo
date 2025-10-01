#!/bin/bash  
# SERVER_URL=https://192.168.3.55:4443 ROOM_ID=123456 MEDIA_FILE=./../resources/killer.mp4  ./push_ffmpeg_h264.sh
# 显示脚本使用说明  
function show_usage() {  
    echo "USAGE:"  
    echo "  SERVER_URL=https://my.mediasoup-demo.org:4443 ROOM_ID=test MEDIA_FILE=./test.mp4 ./mediasoup_test.sh"  
    echo "WHERE:"  
    echo "  - SERVER_URL: mediasoup-demo API服务器的URL"  
    echo "  - ROOM_ID: mediasoup-demo房间ID（需提前创建）"  
    echo "  - MEDIA_FILE: 包含音频+视频的文件路径（如.mp4文件）"  
    echo "REQUIREMENTS:"  
    echo "  - ffmpeg: 用于流传输音频和视频"  
    echo "  - httpie: 命令行HTTP客户端"  
    echo "  - jq: 命令行JSON处理器"  
}  
  
# 检查环境变量是否设置  
check_var() {  
    local var_name=$1  
    if [ -z "${!var_name}" ]; then  
        >&2 echo "ERROR: missing ${var_name} environment variable"  
        show_usage  
        exit 1  
    fi  
}  
  
check_var SERVER_URL  
check_var ROOM_ID  
check_var MEDIA_FILE  
  
# 检查依赖工具是否安装  
check_tools() {  
    local tool=$1  
    if [ "$(command -v $tool)" == "" ]; then  
        >&2 echo "ERROR: $tool command not found, please install it"  
        show_usage  
        exit 1  
    fi  
}  
  
check_tools ffmpeg  
check_tools http  
check_tools jq  

# 设置脚本执行时遇到错误即退出  

set -e

# 设置固定的测试参数（非生产环境使用）
#BROADCASTER_ID=$(LC_CTYPE=C tr -dc A-Za-z0-9 < /dev/urandom | fold -w ${1:-32} | head -n 1)
BROADCASTER_ID="HPdCTbXviNM8Yl8edFEHXaJkay5xIgFV"  
HTTPIE_COMMAND="http --verify=no --check-status"  
AUDIO_SSRC=1111  
AUDIO_PT=100  
VIDEO_SSRC=2222  
VIDEO_PT=107 


#===================================================================================================

# 通过发送一个简单的HTTP GET请求来验证具有ROOM_ID的房间是否确实存在。  
# 如果不存在，则中止操作，因为我们不允许初始化房间。

# 验证房间是否存在  
echo ">>> 验证房间 '${ROOM_ID}' 是否存在..."  

${HTTPIE_COMMAND} -v \
	GET ${SERVER_URL}/rooms/${ROOM_ID}

sleep 2  

#===================================================================================================

# 在服务器上创建Broadcaster实体  
echo ">>> creating Broadcaster..."

${HTTPIE_COMMAND} -v \
	POST ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters \
	id="${BROADCASTER_ID}" \
	displayName="Broadcaster" \
	device:='{"name": "FFmpeg"}' \

sleep 2  

#=================================================================================================== 
# 脚本退出时删除Broadcaster  

trap 'echo ">>>  脚本以状态码 $?  退出"; ${HTTPIE_COMMAND} -v DELETE ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters/${BROADCASTER_ID}' EXIT

#===================================================================================================

# 创建用于音频的PlainTransport  
echo ">>> 创建用于生产音频的mediasoup PlainTransport..."  

res=$(${HTTPIE_COMMAND}\
	POST ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters/${BROADCASTER_ID}/transports \
	type="plain" \
	comedia:=true \
	rtcpMux:=false) \

echo "$res"  

eval "$(echo ${res} | jq -r '@sh "audioTransportId=\(.id) audioTransportIp=\(.ip) audioTransportPort=\(.port) audioTransportRtcpPort=\(.rtcpPort)"')"

sleep 2  

#===================================================================================================

# 创建用于视频的PlainTransport  
echo ">>> 创建用于生产视频的mediasoup PlainTransport..."  

res=$(${HTTPIE_COMMAND} \
	POST ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters/${BROADCASTER_ID}/transports \
	type="plain" \
	comedia:=true \
	rtcpMux:=false) \

echo "$res"  

eval "$(echo ${res} | jq -r '@sh "videoTransportId=\(.id) videoTransportIp=\(.ip) videoTransportPort=\(.port) videoTransportRtcpPort=\(.rtcpPort)"')"

sleep 2  

#=================================================================================================== 

# 创建音频频Producer 
echo ">>> 创建mediasoup音频频Producer..."  

${HTTPIE_COMMAND} -v \
	POST ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters/${BROADCASTER_ID}/transports/${audioTransportId}/producers \
	kind="audio" \
	rtpParameters:="{ \"codecs\": [{ \"mimeType\":\"audio/opus\", \"payloadType\":${AUDIO_PT}, \"clockRate\":48000, \"channels\":2, \"parameters\":{ \"sprop-stereo\":1 } }], \"encodings\": [{ \"ssrc\":${AUDIO_SSRC} }] }" \

sleep 2


#===================================================================================================

# 创建视频Producer  
echo ">>> 创建mediasoup视频Producer..."  

${HTTPIE_COMMAND} -v\
	POST ${SERVER_URL}/rooms/${ROOM_ID}/broadcasters/${BROADCASTER_ID}/transports/${videoTransportId}/producers \
	kind="video" \
	rtpParameters:="{ \"codecs\": [{ \"clockRate\": 90000, \"mimeType\": \"video/H264\", \"payloadType\": ${VIDEO_PT}, \"parameters\": { \"level-asymmetry-allowed\": 1, \"packetization-mode\": 1, \"profile-level-id\": \"42e01f\", \"x-google-start-bitrate\": 1000 }, \"rtcpFeedback\": [{ \"type\": \"nack\", \"parameter\": \"\" }, { \"type\": \"nack\", \"parameter\": \"pli\" }, { \"type\": \"ccm\", \"parameter\": \"fir\" }, { \"type\": \"goog-remb\", \"parameter\": \"\" }, { \"type\": \"transport-cc\", \"parameter\": \"\" }] }], \"encodings\": [{ \"ssrc\": ${VIDEO_SSRC} }] }"


sleep 2

#===================================================================================================

# 运行ffmpeg命令发送RTP流  
echo ">>> 运行ffmpeg..."  


ffmpeg \
      -re \
      -v info \
      -stream_loop -1 \
      -i ${MEDIA_FILE} \
      -map 0:a:0 \
      -acodec libopus -ab 128k -ac 2 -ar 48000 \
      -map 0:v:0 \
      -pix_fmt yuv420p -c:v libx264 -preset veryfast -b:v 1000k -bufsize 2000k -maxrate 1000k -x264-params "level=1.3:profile=baseline:bframes=0" \
      -f tee \
      "[select=a:f=rtp:ssrc=${AUDIO_SSRC}:payload_type=${AUDIO_PT}]rtp://${audioTransportIp}:${audioTransportPort}?rtcpport=${audioTransportRtcpPort}|[select=v:f=rtp:ssrc=${VIDEO_SSRC}:payload_type=${VIDEO_PT}]rtp://${videoTransportIp}:${videoTransportPort}?rtcpport=${videoTransportRtcpPort}"
