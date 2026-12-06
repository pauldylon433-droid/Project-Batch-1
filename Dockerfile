# 梗海关 Context Customs — CloudBase 云托管镜像
#
# 与自托管版本的区别：
#   本镜像不包含、也不需要 zhihu-cli 二进制。
#   容器通过 HTTPS 直接调用知乎开放平台（Bearer 鉴权），
#   凭据只从环境变量 ZHIHU_ACCESS_SECRET 读取，不写入镜像。
#
# CloudBase 云托管要求：
#   - 服务必须监听 PORT 环境变量指定的端口（平台默认注入 80）
#   - 必须监听 0.0.0.0，不能只监听 127.0.0.1

FROM node:22-slim AS builder
WORKDIR /app

# 先装依赖，利用层缓存
COPY package.json package-lock.json* ./
RUN npm ci --include=dev

# 构建前端静态产物
COPY . .
RUN npm run build


FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production

# 运行期无需任何第三方运行时依赖（服务端只用 node: 内置模块），
# 但保留 package.json 以便 npm ci 行为一致
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev \
 && npm cache clean --force

# 只拷贝运行所需文件
COPY --from=builder /app/dist ./dist
COPY server ./server
COPY shared ./shared

# CloudBase 会注入 PORT；这里给出本地默认值
ENV PORT=80 \
    HOST=0.0.0.0 \
    ZHIHU_TRANSPORT=http \
    MHG_ZHIDA_GAP_MS=5000

EXPOSE 80

# 健康检查走只读接口，不消耗开放平台内容额度
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||80)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
