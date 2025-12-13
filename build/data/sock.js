"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SockMessage = void 0;
class SockMessage {
    constructor(options) {
        this.type = options.type;
        this.message = options.message;
        this.references = options.references;
        this.token = options.token;
        this.clientId = options.clientId;
        this.filePath = options.filePath;
        this.oldFilePath = options.oldFilePath;
        this.newFilePath = options.newFilePath;
        this.lockInfo = options.lockInfo;
        this.locks = options.locks;
        this.success = options.success;
    }
}
exports.SockMessage = SockMessage;
//# sourceMappingURL=sock.js.map