"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const typedi_1 = require("typedi");
const winston_1 = __importDefault(require("winston"));
const sock_1 = require("../data/sock");
const store_1 = require("../shared/store");
const lock_1 = __importDefault(require("./lock"));
let SockService = class SockService {
    constructor(logger, lockService) {
        this.logger = logger;
        this.lockService = lockService;
        this.clients = [];
        this.clientIdMap = new Map(); // 连接到clientId的映射
    }
    getClients() {
        return this.clients;
    }
    addClient(conn, clientId) {
        if (this.clients.indexOf(conn) === -1) {
            this.clients.push(conn);
            if (clientId) {
                this.clientIdMap.set(conn, clientId);
            }
        }
    }
    removeClient(conn) {
        const index = this.clients.indexOf(conn);
        if (index !== -1) {
            this.clients.splice(index, 1);
            this.clientIdMap.delete(conn);
        }
    }
    handleMessage(conn, data, clientId, username) {
        const { type, filePath } = data;
        switch (type) {
            case 'acquireLock':
                if (filePath && clientId) {
                    const success = this.lockService.acquire(filePath, clientId, username);
                    const lockInfo = this.lockService.getLockInfo(filePath);
                    // 回复当前客户端
                    conn.write(JSON.stringify({
                        type: success ? 'lockAcquired' : 'lockFailed',
                        filePath,
                        success,
                        lockInfo,
                    }));
                    // 广播锁状态更新
                    this.broadcastLockStatus();
                }
                break;
            case 'releaseLock':
                if (filePath && clientId) {
                    this.lockService.release(filePath, clientId);
                    // 回复当前客户端
                    conn.write(JSON.stringify({
                        type: 'lockReleased',
                        filePath,
                        success: true,
                    }));
                    // 广播锁状态更新
                    this.broadcastLockStatus();
                }
                break;
            default:
                // 默认行为：回显原消息
                conn.write(JSON.stringify(data));
                break;
        }
    }
    broadcastLockStatus() {
        const locks = this.lockService.getAllLocks();
        this.sendMessage(new sock_1.SockMessage({
            type: 'lockStatus',
            locks,
        }));
    }
    sendMessage(msg) {
        if (msg.type === 'manuallyRunScript') {
            store_1.shareStore.getAuthInfo().then((authInfo) => {
                const needSendClients = this.clients.filter((c) => {
                    const headerToken = c.url.replace(`${c.pathname}?token=`, '');
                    return headerToken === msg.token;
                });
                needSendClients.forEach((x) => x.write(JSON.stringify(msg)));
            });
            return;
        }
        this.clients.forEach((x) => {
            x.write(JSON.stringify(msg));
        });
    }
};
SockService = __decorate([
    (0, typedi_1.Service)(),
    __param(0, (0, typedi_1.Inject)('logger')),
    __metadata("design:paramtypes", [winston_1.default.Logger, lock_1.default])
], SockService);
exports.default = SockService;
//# sourceMappingURL=sock.js.map