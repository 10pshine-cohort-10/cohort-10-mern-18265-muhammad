// @ts-check
import { expect } from "chai";
import sinon from "sinon";
import app from "../../src/app.js";
import logger from "../../src/config/logger.js";
import SessionModel from "../../src/models/Session.js";
import UserModel from "../../src/models/User.js";
import { generateAccessToken } from "../../src/utils/generateTokens.js";

/** @type {any} */
const Session = SessionModel;
/** @type {any} */
const User = UserModel;

describe("Auth routes", () => {

    /** @type {import("node:http").Server} */
    let server;
    /** @type {string} */
    let baseUrl;

    before(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const address = server.address();
                const port = address && typeof address === "object" ? address.port : 0;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve(undefined);
            });
        });
    });

    after(async () => {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve(undefined));
        });
    });

    /**
     * @param {string} path
     * @param {{ body?: unknown; cookie?: string; rawBody?: string }} [options]
     */
    const post = (path, { body, cookie, rawBody } = {}) => {
        /** @type {Record<string, string>} */
        const headers = {};

        if (body !== undefined || rawBody !== undefined) {
            headers["content-type"] = "application/json";
        }

        if (cookie) {
            headers.cookie = cookie;
        }

        return fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers,
            body: rawBody !== undefined
                ? rawBody
                : body !== undefined
                    ? JSON.stringify(body)
                    : undefined
        });
    };

    it("should reject a malformed refresh cookie with 401", async () => {
        const response = await post("/api/auth/refresh", {
            cookie: "refreshToken=j:%7B%7D"
        });

        expect(response.status).to.equal(401);
        expect(await response.json()).to.include({
            success: false,
            message: "Refresh token is missing."
        });
    });

    it("should clear cookies and return 200 on logout with a malformed refresh cookie", async () => {
        const response = await post("/api/auth/logout", {
            cookie: "refreshToken=j:%7B%7D"
        });

        expect(response.status).to.equal(200);
        expect(await response.json()).to.include({
            success: true,
            message: "Logout successful."
        });

        const setCookies = response.headers.getSetCookie();
        expect(setCookies.join("; ")).to.include("accessToken=;");
        expect(setCookies.join("; ")).to.include("refreshToken=;");
    });

    it("should return 400 for malformed login JSON without logging the password", async () => {
        const warnStub = sinon.stub(logger, "warn");
        const password = "super-secret-password";

        try {
            const response = await post("/api/auth/login", {
                rawBody: `{"email":"user@example.com","password":"${password}"`
            });

            expect(response.status).to.equal(400);
            expect(await response.json()).to.include({
                success: false,
                message: "Invalid JSON payload."
            });

            expect(warnStub.called).to.equal(true);

            const logData = /** @type {Record<string, any>} */ (warnStub.firstCall.args[0]);
            const serializedLogs = JSON.stringify(warnStub.args);

            expect(serializedLogs).to.not.include(password);
            expect(serializedLogs).to.not.include('"body"');
            expect(logData).to.have.all.keys("method", "url", "statusCode", "errorName", "stack");
            expect(logData.errorName).to.equal("SyntaxError");
            expect(logData.stack).to.be.a("string").and.include("at ");
        } finally {
            warnStub.restore();
        }
    });

    it("should revoke all sessions for an authenticated logout-all request", async () => {
        const accessToken = generateAccessToken("507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012");

        sinon.stub(Session, "findOne").resolves({ _id: "session123" });
        sinon.stub(User, "findById").resolves({
            _id: "user123",
            name: "Fazeel",
            email: "fazeel@example.com"
        });
        const updateManyStub = sinon.stub(Session, "updateMany").resolves({ modifiedCount: 3 });

        try {
            const response = await post("/api/auth/logout-all", {
                cookie: `accessToken=${accessToken}`
            });

            expect(response.status).to.equal(200);
            expect(await response.json()).to.include({
                success: true,
                message: "Logged out from all sessions successfully."
            });

            expect(updateManyStub.calledOnce).to.equal(true);

            const [filter, update] = updateManyStub.firstCall.args;

            expect(filter).to.deep.equal({ user: "user123", revokedAt: null });
            expect(update.$set.revokedAt).to.be.instanceOf(Date);
            expect(update.$set.revokeReason).to.equal("logout");

            const setCookies = response.headers.getSetCookie();
            expect(setCookies.join("; ")).to.include("accessToken=;");
            expect(setCookies.join("; ")).to.include("refreshToken=;");
        } finally {
            sinon.restore();
        }
    });

    it("should require authentication for logout-all", async () => {
        const response = await post("/api/auth/logout-all");

        expect(response.status).to.equal(401);
    });

    it("should not block logout or refresh after the login rate limit is hit", async () => {
        for (let attempt = 0; attempt < 25; attempt += 1) {
            const response = await post("/api/auth/login", {
                body: { email: "not-an-email", password: "x" }
            });

            if (response.status === 429) {
                break;
            }

            expect(response.status).to.equal(400);
        }

        const limitedLogin = await post("/api/auth/login", {
            body: { email: "not-an-email", password: "x" }
        });
        expect(limitedLogin.status).to.equal(429);

        const logoutResponse = await post("/api/auth/logout");
        expect(logoutResponse.status).to.equal(200);

        const refreshResponse = await post("/api/auth/refresh");
        expect(refreshResponse.status).to.equal(401);
    });

});
