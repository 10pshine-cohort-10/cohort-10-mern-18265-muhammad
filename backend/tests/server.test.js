// @ts-check
import { EventEmitter } from "node:events";
import { expect } from "chai";
import sinon from "sinon";
import { startServer } from "../src/server.js";

describe("Server startup", () => {

    const originalNodeEnv = process.env.NODE_ENV;
    const originalSecret = process.env.ACCESS_TOKEN_SECRET;
    const originalRefreshSecret = process.env.REFRESH_TOKEN_SECRET;

    beforeEach(() => {
        process.env.NODE_ENV = "test";
        process.env.ACCESS_TOKEN_SECRET = "test-only-secret";
        process.env.REFRESH_TOKEN_SECRET = "test-only-refresh-secret";
    });

    afterEach(() => {
        sinon.restore();

        if (originalNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = originalNodeEnv;
        }

        if (originalSecret === undefined) {
            delete process.env.ACCESS_TOKEN_SECRET;
        } else {
            process.env.ACCESS_TOKEN_SECRET = originalSecret;
        }

        if (originalRefreshSecret === undefined) {
            delete process.env.REFRESH_TOKEN_SECRET;
        } else {
            process.env.REFRESH_TOKEN_SECRET = originalRefreshSecret;
        }
    });

    it("should log success and return the server when listening succeeds", async () => {
        /** @type {any} */
        const fakeServer = new EventEmitter();
        const connectStub = sinon.stub().resolves();
        const disconnectStub = sinon.stub().resolves();
        const logStub = sinon.stub();

        const server = await startServer({
            port: 5000,
            connect: connectStub,
            disconnect: disconnectStub,
            listen: (_port, onListening) => {
                onListening();
                return fakeServer;
            },
            log: logStub
        });

        expect(server).to.equal(fakeServer);
        expect(connectStub.calledOnce).to.equal(true);
        expect(disconnectStub.called).to.equal(false);
        expect(logStub.calledOnceWithExactly("Server running on port 5000")).to.equal(true);
    });

    it("should not log success, should disconnect the DB, and should fail when listen errors", async () => {
        /** @type {any} */
        const fakeServer = new EventEmitter();
        const listenError = new Error("Port already in use");
        const connectStub = sinon.stub().resolves();
        const disconnectStub = sinon.stub().resolves();
        const logStub = sinon.stub();

        const startup = startServer({
            port: 5000,
            connect: connectStub,
            disconnect: disconnectStub,
            listen: () => {
                queueMicrotask(() => {
                    fakeServer.emit("error", listenError);
                });

                return fakeServer;
            },
            log: logStub
        });

        let caughtError;

        try {
            await startup;
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.equal(listenError);
        expect(logStub.called).to.equal(false);
        expect(disconnectStub.calledOnce).to.equal(true);
    });

    it("should fail startup when REFRESH_TOKEN_SECRET is missing", async () => {
        delete process.env.REFRESH_TOKEN_SECRET;

        const connectStub = sinon.stub().resolves();
        const disconnectStub = sinon.stub().resolves();

        let caughtError;

        try {
            await startServer({
                port: 5000,
                connect: connectStub,
                disconnect: disconnectStub,
                listen: () => /** @type {any} */ (new EventEmitter()),
                log: sinon.stub()
            });
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.be.instanceOf(Error);
        expect(/** @type {Error} */ (caughtError).message).to.equal(
            "REFRESH_TOKEN_SECRET is missing or empty."
        );
        expect(connectStub.called).to.equal(false);
        expect(disconnectStub.called).to.equal(false);
    });

    it("should fail startup when NODE_ENV is not development, test, or production", async () => {
        process.env.NODE_ENV = "staging";

        const connectStub = sinon.stub().resolves();
        const disconnectStub = sinon.stub().resolves();

        let caughtError;

        try {
            await startServer({
                port: 5000,
                connect: connectStub,
                disconnect: disconnectStub,
                listen: () => /** @type {any} */ (new EventEmitter()),
                log: sinon.stub()
            });
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.be.instanceOf(Error);
        expect(/** @type {Error} */ (caughtError).message).to.equal(
            "NODE_ENV must be development, test, or production."
        );
        expect(connectStub.called).to.equal(false);
        expect(disconnectStub.called).to.equal(false);
    });

});
