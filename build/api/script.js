"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const util_1 = require("../config/util");
const express_1 = require("express");
const typedi_1 = require("typedi");
const config_1 = __importDefault(require("../config"));
const fs = __importStar(require("fs/promises"));
const celebrate_1 = require("celebrate");
const path_1 = require("path");
const script_1 = __importDefault(require("../services/script"));
const lock_1 = __importDefault(require("../services/lock"));
const sock_1 = __importDefault(require("../services/sock"));
const multer_1 = __importDefault(require("multer"));
const utils_1 = require("../shared/utils");
const sock_2 = require("../data/sock");
const store_1 = require("../shared/store");
const route = (0, express_1.Router)();
const storage = multer_1.default.diskStorage({
    destination: function (req, file, cb) {
        cb(null, config_1.default.scriptPath);
    },
    filename: function (req, file, cb) {
        cb(null, file.originalname);
    },
});
const upload = (0, multer_1.default)({ storage: storage });
exports.default = (app) => {
    app.use('/scripts', route);
    route.get('/', (0, celebrate_1.celebrate)({
        query: celebrate_1.Joi.object({
            path: celebrate_1.Joi.string().optional().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        const logger = typedi_1.Container.get('logger');
        try {
            let result = [];
            const blacklist = [
                'node_modules',
                '.git',
                '.pnpm',
                'pnpm-lock.yaml',
                'yarn.lock',
                'package-lock.json',
            ];
            if (req.query.path) {
                result = await (0, util_1.readDir)(req.query.path, config_1.default.scriptPath, blacklist);
            }
            else {
                result = await (0, util_1.readDirs)(config_1.default.scriptPath, config_1.default.scriptPath, blacklist, (a, b) => {
                    if (a.type === b.type) {
                        return a.title.localeCompare(b.title);
                    }
                    else {
                        return a.type === 'directory' ? -1 : 1;
                    }
                });
            }
            res.send({
                code: 200,
                data: result,
            });
        }
        catch (e) {
            logger.error('🔥 error: %o', e);
            return next(e);
        }
    });
    route.get('/detail', (0, celebrate_1.celebrate)({
        query: celebrate_1.Joi.object({
            path: celebrate_1.Joi.string().optional().allow(''),
            file: celebrate_1.Joi.string().required(),
        }).unknown(true),
    }), async (req, res, next) => {
        var _a, _b;
        try {
            const scriptService = typedi_1.Container.get(script_1.default);
            const content = await scriptService.getFile(((_a = req.query) === null || _a === void 0 ? void 0 : _a.path) || '', req.query.file);
            // 获取锁状态
            const lockService = typedi_1.Container.get(lock_1.default);
            const clientId = req.headers['x-client-id'];
            const filePath = scriptService.checkFilePath(((_b = req.query) === null || _b === void 0 ? void 0 : _b.path) || '', req.query.file);
            const lockInfo = {
                isLocked: false,
                isOwnLock: false,
                lockedBy: null,
            };
            if (filePath) {
                const lock = lockService.getLockInfo(filePath);
                if (lock) {
                    lockInfo.lockedBy = lock.username;
                    lockInfo.isOwnLock = !!clientId && lock.clientId === clientId;
                    lockInfo.isLocked = !lockInfo.isOwnLock;
                }
            }
            res.send({ code: 200, data: { content, lockInfo } });
        }
        catch (e) {
            return next(e);
        }
    });
    route.get('/:file', (0, celebrate_1.celebrate)({
        params: celebrate_1.Joi.object({
            file: celebrate_1.Joi.string().required(),
        }).unknown(true),
        query: celebrate_1.Joi.object({
            path: celebrate_1.Joi.string().optional().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        var _a;
        try {
            const scriptService = typedi_1.Container.get(script_1.default);
            const content = await scriptService.getFile(((_a = req.query) === null || _a === void 0 ? void 0 : _a.path) || '', req.params.file);
            res.send({ code: 200, data: content });
        }
        catch (e) {
            return next(e);
        }
    });
    route.post('/', upload.single('file'), (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().optional().allow(''),
            content: celebrate_1.Joi.string().optional().allow(''),
            originFilename: celebrate_1.Joi.string().optional().allow(''),
            directory: celebrate_1.Joi.string().optional().allow('')
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, path, content, originFilename, directory } = req.body;
            const clientRelativePath = path || '';
            if (!path) {
                path = config_1.default.scriptPath;
            }
            if (!path.endsWith('/')) {
                path += '/';
            }
            if (!path.startsWith('/')) {
                path = (0, path_1.join)(config_1.default.scriptPath, path);
            }
            if (config_1.default.writePathList.every((x) => !path.startsWith(x))) {
                return res.send({
                    code: 403,
                    message: '暂无权限',
                });
            }
            if (req.file) {
                await fs.rename(req.file.path, (0, path_1.join)(path, filename));
                return res.send({ code: 200 });
            }
            if (directory) {
                await fs.mkdir((0, path_1.join)(path, directory), { recursive: true });
                return res.send({ code: 200 });
            }
            if (!originFilename) {
                originFilename = filename;
            }
            const originFilePath = (0, path_1.join)(path, `${originFilename.replace(/\//g, '')}`);
            const filePath = (0, path_1.join)(path, `${filename.replace(/\//g, '')}`);
            // 锁校验
            const clientId = req.headers['x-client-id'];
            if (clientId) {
                const lockService = typedi_1.Container.get(lock_1.default);
                if (lockService.isLocked(filePath, clientId)) {
                    const lockInfo = lockService.getLockInfo(filePath);
                    return res.send({
                        code: 409,
                        message: `文件正在被用户 ${lockInfo === null || lockInfo === void 0 ? void 0 : lockInfo.username} 编辑，无法保存`,
                    });
                }
            }
            const fileExists = await (0, util_1.fileExist)(filePath);
            if (fileExists) {
                await fs.copyFile(originFilePath, (0, path_1.join)(config_1.default.bakPath, originFilename.replace(/\//g, '')));
                if (filename !== originFilename) {
                    await (0, util_1.rmPath)(originFilePath);
                }
            }
            await (0, utils_1.writeFileWithLock)(filePath, content);
            const sockService = typedi_1.Container.get(sock_1.default);
            // 新建文件：立即为创建者加锁并广播，避免其他端抢占编辑/调试
            if (!fileExists && clientId) {
                const authInfo = await store_1.shareStore.getAuthInfo();
                const username = (authInfo === null || authInfo === void 0 ? void 0 : authInfo.username) || '';
                const lockService = typedi_1.Container.get(lock_1.default);
                lockService.acquire(filePath, clientId, username);
                sockService.broadcastLockStatus();
            }
            // 广播：文件内容已更新（用于其他端提示刷新）
            const clientFilePath = ['/ql/data/scripts', clientRelativePath, filename]
                .filter(Boolean)
                .join('/')
                .replace(/\/+/g, '/');
            sockService.sendMessage(new sock_2.SockMessage({
                type: 'scriptUpdated',
                filePath: clientFilePath,
                clientId,
            }));
            return res.send({ code: 200 });
        }
        catch (e) {
            return next(e);
        }
    });
    route.put('/', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().optional().allow(''),
            content: celebrate_1.Joi.string().required().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, content, path } = req.body;
            const scriptService = typedi_1.Container.get(script_1.default);
            const filePath = scriptService.checkFilePath(path, filename);
            if (!filePath) {
                return res.send({
                    code: 403,
                    message: '暂无权限',
                });
            }
            // 锁校验
            const clientId = req.headers['x-client-id'];
            if (clientId) {
                const lockService = typedi_1.Container.get(lock_1.default);
                if (lockService.isLocked(filePath, clientId)) {
                    const lockInfo = lockService.getLockInfo(filePath);
                    return res.send({
                        code: 409,
                        message: `文件正在被用户 ${lockInfo === null || lockInfo === void 0 ? void 0 : lockInfo.username} 编辑，无法保存`,
                    });
                }
            }
            await (0, utils_1.writeFileWithLock)(filePath, content);
            // 广播：文件内容已更新（用于其他端提示刷新）
            const sockService = typedi_1.Container.get(sock_1.default);
            const clientFilePath = ['/ql/data/scripts', path || '', filename]
                .filter(Boolean)
                .join('/')
                .replace(/\/+/g, '/');
            sockService.sendMessage(new sock_2.SockMessage({
                type: 'scriptUpdated',
                filePath: clientFilePath,
                clientId,
            }));
            return res.send({ code: 200 });
        }
        catch (e) {
            return next(e);
        }
    });
    route.delete('/', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().optional().allow(''),
            type: celebrate_1.Joi.string().optional(),
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, path } = req.body;
            if (!path) {
                path = '';
            }
            const scriptService = typedi_1.Container.get(script_1.default);
            const filePath = scriptService.checkFilePath(path, filename);
            if (!filePath) {
                return res.send({
                    code: 403,
                    message: '暂无权限',
                });
            }
            const clientId = req.headers['x-client-id'];
            if (clientId) {
                const lockService = typedi_1.Container.get(lock_1.default);
                if (lockService.isLocked(filePath, clientId)) {
                    const lockInfo = lockService.getLockInfo(filePath);
                    return res.send({
                        code: 409,
                        message: `文件正在被用户 ${lockInfo === null || lockInfo === void 0 ? void 0 : lockInfo.username} 编辑，无法删除`,
                    });
                }
            }
            await (0, util_1.rmPath)(filePath);
            // 广播：文件已被删除（用于其他端提示）
            const sockService = typedi_1.Container.get(sock_1.default);
            const clientFilePath = ['/ql/data/scripts', path, filename]
                .filter(Boolean)
                .join('/')
                .replace(/\/+/g, '/');
            sockService.sendMessage(new sock_2.SockMessage({
                type: 'scriptDeleted',
                filePath: clientFilePath,
                clientId,
            }));
            res.send({ code: 200 });
        }
        catch (e) {
            return next(e);
        }
    });
    route.post('/download', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().optional().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, path } = req.body;
            if (!path) {
                path = '';
            }
            const scriptService = typedi_1.Container.get(script_1.default);
            const filePath = scriptService.checkFilePath(path, filename);
            if (!filePath) {
                return res.send({
                    code: 403,
                    message: '暂无权限',
                });
            }
            return res.download(filePath, filename, (err) => {
                if (err) {
                    return next(err);
                }
            });
        }
        catch (e) {
            return next(e);
        }
    });
    route.put('/run', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            content: celebrate_1.Joi.string().optional().allow(''),
            path: celebrate_1.Joi.string().optional().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        const logger = typedi_1.Container.get('logger');
        try {
            let { filename, content, path } = req.body;
            const loginToken = (0, util_1.getToken)(req);
            if (!path) {
                path = '';
            }
            const { name, ext } = (0, path_1.parse)(filename);
            const filePath = (0, path_1.join)(config_1.default.scriptPath, path, `${name}.swap${ext}`);
            // 锁校验
            const clientId = req.headers['x-client-id'];
            const originalFilePath = (0, path_1.join)(config_1.default.scriptPath, path, filename);
            if (clientId) {
                const lockService = typedi_1.Container.get(lock_1.default);
                if (lockService.isLocked(originalFilePath, clientId)) {
                    const lockInfo = lockService.getLockInfo(originalFilePath);
                    return res.send({
                        code: 409,
                        message: `文件正在被用户 ${lockInfo === null || lockInfo === void 0 ? void 0 : lockInfo.username} 编辑，无法运行`,
                    });
                }
            }
            await (0, utils_1.writeFileWithLock)(filePath, content || '');
            const scriptService = typedi_1.Container.get(script_1.default);
            const result = await scriptService.runScript(filePath, loginToken);
            res.send(result);
        }
        catch (e) {
            return next(e);
        }
    });
    route.put('/stop', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().optional().allow(''),
            pid: celebrate_1.Joi.number().optional().allow(''),
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, path, pid } = req.body;
            if (!path) {
                path = '';
            }
            const { name, ext } = (0, path_1.parse)(filename);
            const filePath = (0, path_1.join)(config_1.default.scriptPath, path, `${name}.swap${ext}`);
            const logPath = (0, path_1.join)(config_1.default.logPath, path, `${name}.swap`);
            const scriptService = typedi_1.Container.get(script_1.default);
            const result = await scriptService.stopScript(filePath, pid);
            setTimeout(() => {
                (0, util_1.rmPath)(logPath);
            }, 3000);
            res.send(result);
        }
        catch (e) {
            return next(e);
        }
    });
    route.put('/rename', (0, celebrate_1.celebrate)({
        body: celebrate_1.Joi.object({
            filename: celebrate_1.Joi.string().required(),
            path: celebrate_1.Joi.string().allow(''),
            newFilename: celebrate_1.Joi.string().required(),
        }).unknown(true),
    }), async (req, res, next) => {
        try {
            let { filename, path, newFilename } = req.body;
            if (!path) {
                path = '';
            }
            const scriptService = typedi_1.Container.get(script_1.default);
            const filePath = scriptService.checkFilePath(path, filename);
            if (!filePath) {
                return res.send({
                    code: 403,
                    message: '暂无权限',
                });
            }
            const newPath = (0, path_1.join)(config_1.default.scriptPath, path, newFilename);
            const clientId = req.headers['x-client-id'];
            if (clientId) {
                const lockService = typedi_1.Container.get(lock_1.default);
                if (lockService.isLocked(filePath, clientId)) {
                    const lockInfo = lockService.getLockInfo(filePath);
                    return res.send({
                        code: 409,
                        message: `文件正在被用户 ${lockInfo === null || lockInfo === void 0 ? void 0 : lockInfo.username} 编辑，无法重命名`,
                    });
                }
            }
            await fs.rename(filePath, newPath);
            // 广播：文件已被重命名（用于其他端提示）
            const sockService = typedi_1.Container.get(sock_1.default);
            const oldClientFilePath = ['/ql/data/scripts', path, filename]
                .filter(Boolean)
                .join('/')
                .replace(/\/+/g, '/');
            const newClientFilePath = ['/ql/data/scripts', path, newFilename]
                .filter(Boolean)
                .join('/')
                .replace(/\/+/g, '/');
            sockService.sendMessage(new sock_2.SockMessage({
                type: 'scriptRenamed',
                oldFilePath: oldClientFilePath,
                newFilePath: newClientFilePath,
                clientId,
            }));
            res.send({ code: 200 });
        }
        catch (e) {
            return next(e);
        }
    });
};
//# sourceMappingURL=script.js.map