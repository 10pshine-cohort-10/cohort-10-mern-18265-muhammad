import { expect } from "chai";
import app from "../../src/app.js";

describe("Auth routes", () => {

    let server;
    let baseUrl;

    before(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const address = server.address();
                baseUrl = `http://127.0.0.1:${address.port}`;
                resolve();
            });
        });
    });

    after(async () => {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    });

    /**
     * @param {string} path
     * @param {{ body?: unknown; cookie?: string }} [options]
     * @returns {Promise<Response>}
     */
    const post = (path, { body, cookie } = {}) => {
        /** @type {Record<string, string>} */
        const headers = {};

        if (body !== undefined) {
            headers["content-type"] = "application/json";
        }

        if (cookie) {
            headers.cookie = cookie;
        }

        return fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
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

    it("should not block logout or refresh after the login rate limit is hit", async () => {
        for (let attempt = 0; attempt < 20; attempt += 1) {
            const response = await post("/api/auth/login", {
                body: { email: "not-an-email", password: "x" }
            });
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
