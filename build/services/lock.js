"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const typedi_1 = require("typedi");
const path_1 = __importDefault(require("path"));
const config_1 = __importDefault(require("../config"));
let LockService = class LockService {
    constructor() {
        this.locks = new Map();
    }
    getServerBase() {
        return path_1.default.posix
            .normalize((config_1.default.scriptPath || '').replace(/\\/g, '/'))
            .replace(/\/+$/, '');
    }
    getClientBase() {
        return '/ql/data/scripts';
    }
    normalizeFilePath(filePath) {
        if (!filePath)
            return filePath;
        const normalizedInput = path_1.default.posix.normalize(filePath.replace(/\\/g, '/'));
        const clientBase = this.getClientBase();
        const serverBase = this.getServerBase();
        if (serverBase && normalizedInput.startsWith(clientBase)) {
            const suffix = normalizedInput.slice(clientBase.length);
            return path_1.default.posix.normalize(`${serverBase}${suffix}`);
        }
        return normalizedInput;
    }
    presentFilePathFromKey(normalizedKey) {
        if (!normalizedKey)
            return normalizedKey;
        const serverBase = this.getServerBase();
        const clientBase = this.getClientBase();
        if (serverBase && normalizedKey.startsWith(serverBase)) {
            const suffix = normalizedKey.slice(serverBase.length);
            return path_1.default.posix.normalize(`${clientBase}${suffix}`);
        }
        return normalizedKey;
    }
    getLockByAnyKey(filePath) {
        const normalized = this.normalizeFilePath(filePath);
        const direct = this.locks.get(normalized);
        if (direct) {
            return { key: normalized, lock: direct };
        }
        const legacy = this.locks.get(filePath);
        if (legacy) {
            // migrate legacy key to normalized key
            this.locks.delete(filePath);
            this.locks.set(normalized, legacy);
            legacy.filePath = this.presentFilePathFromKey(normalized);
            return { key: normalized, lock: legacy };
        }
        return null;
    }
    /**
     * 尝试获取锁
     * @param filePath 文件路径
     * @param clientId 客户端ID
     * @param username 用户名
     * @returns true=获取成功, false=已被他人锁定
     */
    acquire(filePath, clientId, username) {
        const key = this.normalizeFilePath(filePath);
        const found = this.getLockByAnyKey(key);
        const lock = found === null || found === void 0 ? void 0 : found.lock;
        // 1. 无锁 -> 成功
        if (!lock) {
            this.locks.set(key, {
                clientId,
                username,
                filePath: this.presentFilePathFromKey(key),
                timestamp: Date.now(),
            });
            return true;
        }
        // 2. 已被自己锁定 (重入) -> 成功
        if (lock.clientId === clientId) {
            // 更新时间戳
            lock.timestamp = Date.now();
            return true;
        }
        // 3. 被他人锁定 -> 失败
        return false;
    }
    /**
     * 释放锁
     * @param filePath 文件路径
     * @param clientId 客户端ID
     */
    release(filePath, clientId) {
        const found = this.getLockByAnyKey(filePath);
        const lock = found === null || found === void 0 ? void 0 : found.lock;
        if (lock && lock.clientId === clientId) {
            this.locks.delete(found.key);
        }
    }
    /**
     * 客户端断开时，清理其所有锁
     * @param clientId 客户端ID
     * @returns 被释放的文件路径列表
     */
    releaseByClient(clientId) {
        const releasedFiles = [];
        for (const [path, lock] of this.locks.entries()) {
            if (lock.clientId === clientId) {
                this.locks.delete(path);
                releasedFiles.push(path);
            }
        }
        return releasedFiles;
    }
    /**
     * 检查是否被锁定（用于 API 守卫）
     * @param filePath 文件路径
     * @param clientId 客户端ID
     * @returns true=被他人锁定 (不可写), false=未锁或被自己锁定 (可写)
     */
    isLocked(filePath, clientId) {
        const found = this.getLockByAnyKey(filePath);
        const lock = found === null || found === void 0 ? void 0 : found.lock;
        if (!lock)
            return false;
        return lock.clientId !== clientId;
    }
    /**
     * 获取某个文件的锁信息
     * @param filePath 文件路径
     * @returns 锁信息或undefined
     */
    getLockInfo(filePath) {
        var _a;
        return (_a = this.getLockByAnyKey(filePath)) === null || _a === void 0 ? void 0 : _a.lock;
    }
    /**
     * 获取当前所有锁信息（用于前端初始化状态）
     * @returns 所有锁信息数组
     */
    getAllLocks() {
        return Array.from(this.locks.values());
    }
    /**
     * 清理超时锁（可选，用于防止死锁）
     * @param timeoutMs 超时时间（毫秒）
     * @returns 被清理的文件路径列表
     */
    cleanupStaleLocks(timeoutMs = 24 * 60 * 60 * 1000) {
        const now = Date.now();
        const staleFiles = [];
        for (const [path, lock] of this.locks.entries()) {
            if (now - lock.timestamp > timeoutMs) {
                this.locks.delete(path);
                staleFiles.push(path);
            }
        }
        return staleFiles;
    }
};
LockService = __decorate([
    (0, typedi_1.Service)()
], LockService);
exports.default = LockService;
//# sourceMappingURL=lock.js.map