"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const sockjs_1 = __importDefault(require("sockjs"));
const typedi_1 = require("typedi");
const sock_1 = __importDefault(require("../services/sock"));
const util_1 = require("../config/util");
const store_1 = require("../shared/store");
const auth_1 = require("../shared/auth");
const lock_1 = __importDefault(require("../services/lock"));
const url_1 = __importDefault(require("url"));
exports.default = async ({ server }) => {
    const echo = sockjs_1.default.createServer({ prefix: '/api/ws', log: () => { } });
    const sockService = typedi_1.Container.get(sock_1.default);
    const lockService = typedi_1.Container.get(lock_1.default);
    echo.on('connection', async (conn) => {
        if (!conn.headers || !conn.url || !conn.pathname) {
            conn.close('404');
        }
        const authInfo = await store_1.shareStore.getAuthInfo();
        const platform = (0, util_1.getPlatform)(conn.headers['user-agent'] || '') || 'desktop';
        // 解析 URL 参数获取 token 和 clientId
        const parsedUrl = url_1.default.parse(conn.url, true);
        const headerToken = parsedUrl.query.token;
        const clientId = parsedUrl.query.clientId;
        if ((0, auth_1.isValidToken)(authInfo, headerToken, platform)) {
            sockService.addClient(conn, clientId);
            conn.on('data', (message) => {
                try {
                    const data = JSON.parse(message);
                    sockService.handleMessage(conn, data, clientId, (authInfo === null || authInfo === void 0 ? void 0 : authInfo.username) || 'unknown');
                }
                catch (error) {
                    conn.write(message);
                }
            });
            conn.on('close', function () {
                // 释放该客户端持有的所有锁
                if (clientId) {
                    const releasedFiles = lockService.releaseByClient(clientId);
                    if (releasedFiles.length > 0) {
                        // 广播锁状态更新
                        sockService.broadcastLockStatus();
                    }
                }
                sockService.removeClient(conn);
            });
            // 发送当前所有锁的状态
            const locks = lockService.getAllLocks();
            conn.write(JSON.stringify({
                type: 'lockStatus',
                locks: locks,
            }));
            return;
        }
        conn.close('404');
    });
    echo.installHandlers(server);
};
//# sourceMappingURL=sock.js.map