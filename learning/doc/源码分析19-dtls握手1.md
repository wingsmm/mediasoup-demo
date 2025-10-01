# mediasoup 源码分析（十九）：DTLS握手

## 目录

### 一、DTLS 作用

DTLS（Datagram Transport Layer Security）是UDP层的安全传输协议，主要用于交换SRTP的解密密钥。值得注意的是，DTLS仅用于SRTP密钥交换过程，一旦密钥交换完成，后续的SRTP传输过程则不再使用DTLS。

### 二、DTLS 关注点

#### 1. 角色

DTLS的角色是在SDP协商时确定的。SDP协议中的`a=setup`字段有三个可选值：

- `a=setup:actpass`：既可以是客户端，也可以是服务器
- `a=setup:active`：客户端
- `a=setup:passive`：服务器

Chrome浏览器和mediasoup在DTLS协商过程中都可以扮演客户端或服务器角色，具体由返回的answer SDP中的`a=setup`值决定。

#### 2. Fingerprint 指纹

DTLS的Fingerprint用于验证证书的正确性，它是基于证书生成的哈希值。在验证证书有效性之前，会先检查这个Fingerprint值。Fingerprint的值就是SDP中的`a=fingerprint`值。验证Fingerprint的原理是基于收到的证书重新计算Fingerprint，并与通过SDP信令收到的Fingerprint进行比较，如果相等则说明证书未被篡改。

以下是验证Fingerprint的示例代码：

```cpp
inline bool DtlsTransport::CheckRemoteFingerprint()
{
    // ... 省略部分代码 ...

    // 比较远程Fingerprint与通过信令收到的值
    ret = X509_digest(certificate, hashFunction, binaryFingerprint, &size);
    
    // ... 省略错误处理和Fingerprint格式转换代码 ...

    if (this->remoteFingerprint.value != hexFingerprint) // 判断是否相等
    {
        // ... 输出警告并返回false ...
    }

    // ...
}
```

#### 3. 自签名证书

证书可以提前生成并保存到文件中（如cert.pem），也可以通过代码动态生成。在mediasoup中，如果未提供PEM文件路径，则会动态生成证书和私钥。

以下是证书和私钥生成的示例代码：

```cpp
void DtlsTransport::ClassInit()
{
    // ... 省略部分代码 ...

    // 如果没有提供证书和私钥文件路径，则动态生成
    if (Settings::configuration.dtlsCertificateFile.empty() || Settings::configuration.dtlsPrivateKeyFile.empty())
    {
        GenerateCertificateAndPrivateKey();
    }
    else
    {
        ReadCertificateAndPrivateKeyFromFiles();
    }

    // ... 创建SSL_CTX和生成证书指纹等代码 ...
}
```

注意：由于DTLS证书通常是自签名的，因此在验证证书时总是返回有效（如示例中的`onSslCertificateVerify`回调函数始终返回1）。

```cpp
    void DtlsTransport::ClassInit()  
    {  
        MS_TRACE();  // 追踪或记录函数调用，可能用于调试或日志记录  
    
        // 如果未提供DTLS证书和私钥的PEM文件，那么生成一个X509证书和私钥  
        if (  
        Settings::configuration.dtlsCertificateFile.empty() ||  // 检查DTLS证书文件是否为空  
        Settings::configuration.dtlsPrivateKeyFile.empty())     // 检查DTLS私钥文件是否为空  
        {  
            GenerateCertificateAndPrivateKey();  // 生成证书和私钥  
        }  
        else  
        {  
            ReadCertificateAndPrivateKeyFromFiles();  // 从文件中读取证书和私钥  
        }  
    
        CreateSslCtx();  // 创建一个全局的SSL_CTX，SSL_CTX是OpenSSL中的一个结构体，包含SSL协议的配置信息  
    
        GenerateFingerprints();  // 生成证书指纹，用于验证证书的合法性  
    }

```

