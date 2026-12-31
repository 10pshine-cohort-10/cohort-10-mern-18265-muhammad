// @ts-check
import { expect } from "chai";
import sinon from "sinon";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import UserModel from "../../src/models/User.js";
import SessionModel from "../../src/models/Session.js";
import logger from "../../src/config/logger.js";

/** @type {any} */
const User = UserModel;
/** @type {any} */
const Session = SessionModel;

import { registerUser, loginUser, refreshSession, logoutSession, logoutAllSessions } from "../../src/modules/auth/auth.service.js";
import { generateRefreshToken, hashRefreshToken, verifyRefreshToken } from "../../src/utils/generateTokens.js";


describe("Auth Service - registerUser", () => {

    afterEach(() => {  sinon.restore();  });

    it("should register a new user successfully", async () => {
        sinon.stub(User, "findOne").resolves(null);

        const createStub = sinon.stub(User, "create").callsFake(
            /** @param {any} userData */
            async (userData) => ({
                _id: "user123",
                name: userData.name, email: userData.email, password: userData.password
            })
        );

        const result = await registerUser({
            name: "Fazeel",
            email: "fazeel@example.com",
            password: "password123"
        });

        expect(result).to.have.property("id", "user123");
        expect(result).to.have.property("name", "Fazeel");
        expect(result).to.have.property("email", "fazeel@example.com");

        const savedUser = createStub.firstCall.args[0];

        expect(savedUser.password).to.not.equal("password123");

        const isPasswordHashed = await bcrypt.compare(
            "password123",
            savedUser.password
        );

        expect(isPasswordHashed).to.equal(true);
    });


    it("should reject registration if email already exists", async () => {
        sinon.stub(User, "findOne").resolves({
            _id: "existingUser", email: "fazeel@example.com"
        });

        const createStub = sinon.stub(User, "create");

        /** @type {any} */ let caughtError;

        try {
            await registerUser({
                name: "Fazeel", email: "fazeel@example.com",  password: "password123"
            });
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(409);
        expect(caughtError.message).to.equal("Email already exists.");

        expect(createStub.called).to.equal(false);
    });

});


describe("Auth Service - loginUser", () => {

    afterEach(() => {
        sinon.restore();
    });


    it("should login successfully and create a session with a signed refresh token", async () => {
        const user = {
            _id: "user123", name: "Fazeel", email: "fazeel@example.com",
            password: await bcrypt.hash("password123", 12)
        };

        sinon.stub(User, "findOne").returns({
            select: sinon.stub().resolves(user)
        });

        const createStub = sinon.stub(Session, "create").resolves({ _id: "session123" });

        const result = await loginUser(
            {  email: "fazeel@example.com", password: "password123" },
            { userAgent: "Chrome", ipAddress: "127.0.0.1" }
        );


        expect(result.accessToken).to.be.a("string").and.not.empty;
        expect(result.refreshToken).to.be.a("string").and.not.empty;

        expect(result.user).to.deep.equal({
            id: "user123", name: "Fazeel", email: "fazeel@example.com"
        });

        expect(createStub.calledOnce).to.equal(true);

        const sessionData = createStub.firstCall.args[0];

        expect(sessionData._id).to.be.instanceOf(mongoose.Types.ObjectId);
        expect(sessionData.user).to.equal("user123");

        expect(sessionData.refreshTokenHash).to.equal(hashRefreshToken(result.refreshToken));
        expect(sessionData.expiresAt).to.be.instanceOf(Date);

        const verifiedToken = verifyRefreshToken(result.refreshToken);
        expect(verifiedToken).to.not.equal(null);
        expect(verifiedToken?.sessionId).to.equal(sessionData._id.toString());
        expect(verifiedToken?.tokenHash).to.equal(sessionData.refreshTokenHash);

        expect(sessionData.userAgent).to.equal("Chrome");
        expect(sessionData.ipAddress).to.equal("127.0.0.1");
    });


    it("should use REFRESH_TOKEN_EXPIRES_IN_DAYS for session expiry", async () => {
        const originalDays = process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS;
        process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS = "7";

        try {
            const user = {
                _id: "user123", name: "Fazeel", email: "fazeel@example.com",
                password: await bcrypt.hash("password123", 12)
            };

            sinon.stub(User, "findOne").returns({
                select: sinon.stub().resolves(user)
            });

            const createStub = sinon.stub(Session, "create").resolves({ _id: "session123" });

            const before = Date.now();
            await loginUser({ email: "fazeel@example.com", password: "password123" });
            const after = Date.now();

            const sessionData = createStub.firstCall.args[0];
            const expiryMs = 7 * 24 * 60 * 60 * 1000;

            expect(sessionData.expiresAt.getTime()).to.be.within(
                before + expiryMs - 100,
                after + expiryMs + 100
            );
        } finally {
            if (originalDays === undefined) {
                delete process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS;
            } else {
                process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS = originalDays;
            }
        }
    });


    it("should truncate a long user agent to 500 characters and handle missing user agent", async () => {
        const user = {
            _id: "user123", name: "Fazeel", email: "fazeel@example.com", password: "hashed"
        };

        sinon.stub(bcrypt, "compare").resolves(true);
        sinon.stub(User, "findOne").returns({
            select: sinon.stub().resolves(user)
        });

        const createStub = sinon.stub(Session, "create").resolves({ _id: "session123" });
        const longUserAgent = "a".repeat(501);

        await loginUser(
            { email: "fazeel@example.com", password: "password123" },
            { userAgent: longUserAgent, ipAddress: "127.0.0.1" }
        );
        await loginUser({ email: "fazeel@example.com", password: "password123" });

        expect(createStub.firstCall.args[0].userAgent).to.equal("a".repeat(500));
        expect(createStub.secondCall.args[0].userAgent).to.equal(undefined);
    });


    it("should reject login if email does not exist without skipping bcrypt comparison", async () => {
        sinon.stub(User, "findOne").returns({
            select: sinon.stub().resolves(null)
        });

        const compareStub = sinon.stub(bcrypt, "compare").resolves(false);
        const createStub = sinon.stub(Session, "create");

        /** @type {any} */ let caughtError;

        try {
            await loginUser({ email: "unknown@example.com", password: "password123"
            });

        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid email or password.");

        expect(compareStub.calledOnce).to.equal(true);
        expect(createStub.called).to.equal(false);
    });


    it("should reject login if password is incorrect", async () => {
        const user = {
            _id: "user123", email: "fazeel@example.com", password: await bcrypt.hash("correct-password", 12)
        };

        sinon.stub(User, "findOne").returns({
            select: sinon.stub().resolves(user)
        });

        const createStub = sinon.stub(Session, "create");

        /** @type {any} */ let caughtError;

        try {
            await loginUser({
                email: "fazeel@example.com",
                password: "wrong-password"
            });
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid email or password.");

        expect(createStub.called).to.equal(false);
    });

});



describe("Auth Service - refreshSession", () => {

    afterEach(() => {
        sinon.restore();
    });

    it("should rotate refresh token successfully and keep only the previous hash", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const oldRefreshToken = generateRefreshToken(sessionId);
        const oldTokenHash = hashRefreshToken(oldRefreshToken);

        const selectStub = sinon.stub().resolves({
            _id: sessionId,
            user: "user123",
            refreshTokenHash: oldTokenHash,
            previousRefreshTokenHashes: []
        });
        const findOneStub = sinon.stub(Session, "findOne").returns({
            select: selectStub
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves({
            _id: sessionId,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        });

        sinon.stub(User, "findById").resolves({
            _id: "user123",  name: "Fazeel",  email: "fazeel@example.com"
        });

        const result = await refreshSession(oldRefreshToken);

        expect(result.accessToken).to.be.a("string").and.not.empty;
        expect(result.refreshToken).to.be.a("string").and.not.empty;

        const verifiedNewToken = verifyRefreshToken(result.refreshToken);
        expect(verifiedNewToken).to.not.equal(null);
        expect(verifiedNewToken?.sessionId).to.equal(sessionId);
        expect(result.refreshToken.split(".")).to.have.length(3);

        expect(findOneStub.calledOnce).to.equal(true);

        const [findFilter] = findOneStub.firstCall.args;

        expect(findFilter._id).to.equal(sessionId);
        expect(findFilter.revokedAt).to.equal(null);
        expect(findFilter.expiresAt).to.have.property("$gt");
        expect(selectStub.calledOnceWithExactly("+refreshTokenHash +previousRefreshTokenHashes")).to.equal(true);

        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData, options] = updateStub.firstCall.args;

        expect(filter._id).to.equal(sessionId);
        expect(filter.refreshTokenHash).to.equal(oldTokenHash);
        expect(filter.revokedAt).to.equal(null);
        expect(filter.expiresAt).to.have.property("$gt");
        expect(updateData.$set.refreshTokenHash).to.equal(hashRefreshToken(result.refreshToken));
        expect(updateData.$set.previousRefreshTokenHashes).to.deep.equal([oldTokenHash]);
        expect(updateData.$set.lastUsedAt).to.be.instanceOf(Date);
        expect(updateData).to.not.have.property("$push");
        expect(options.returnDocument).to.equal("after");
        expect(options).to.not.have.property("new");
    });


    it("should reject a malformed refresh token before any DB operation", async () => {
        const findOneStub = sinon.stub(Session, "findOne");
        const updateStub = sinon.stub(Session, "findOneAndUpdate");
        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession("invalid-refresh-token");
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid or expired refresh token. Please login again.");

        expect(findOneStub.called).to.equal(false);
        expect(updateStub.called).to.equal(false);
        expect(userLookupStub.called).to.equal(false);
    });


    it("should reject a validly signed token for a missing session without writing", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves(null)
        });
        const updateStub = sinon.stub(Session, "findOneAndUpdate");
        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(refreshToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid or expired refresh token. Please login again.");
        expect(updateStub.called).to.equal(false);
        expect(userLookupStub.called).to.equal(false);
    });


    it("should reject a tampered signature without revoking any session", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        const replacementChar = refreshToken.endsWith("a") ? "b" : "a";
        const tamperedToken = `${refreshToken.slice(0, -1)}${replacementChar}`;

        const findOneStub = sinon.stub(Session, "findOne");
        const updateStub = sinon.stub(Session, "findOneAndUpdate");
        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(tamperedToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid or expired refresh token. Please login again.");
        expect(findOneStub.called).to.equal(false);
        expect(updateStub.called).to.equal(false);
        expect(userLookupStub.called).to.equal(false);
    });


    it("should revoke the session when an older token more than 51 rotations old is replayed", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const tokens = [generateRefreshToken(sessionId)];

        for (let rotation = 0; rotation < 52; rotation += 1) {
            tokens.push(generateRefreshToken(sessionId));
        }

        const oldToken = tokens[0];
        const currentToken = tokens[tokens.length - 1];
        const previousToken = tokens[tokens.length - 2];

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: hashRefreshToken(currentToken),
                previousRefreshTokenHashes: [hashRefreshToken(previousToken)],
                lastUsedAt: new Date(Date.now() - 1000)
            })
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves({
            _id: sessionId
        });

        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(oldToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Refresh token reuse detected. Please login again.");

        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData] = updateStub.firstCall.args;

        expect(filter._id).to.equal(sessionId);
        expect(filter.revokedAt).to.equal(null);
        expect(updateData.$set.revokedAt).to.be.instanceOf(Date);
        expect(updateData.$set.revokeReason).to.equal("reuse_detected");
        expect(userLookupStub.called).to.equal(false);
    });


    it("should not revoke the session for the immediately previous token within the concurrency grace period", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const previousToken = generateRefreshToken(sessionId);
        const currentToken = generateRefreshToken(sessionId);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: hashRefreshToken(currentToken),
                previousRefreshTokenHashes: [hashRefreshToken(previousToken)],
                lastUsedAt: new Date(Date.now() - 1000)
            })
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate");
        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(previousToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid or expired refresh token. Please login again.");
        expect(updateStub.called).to.equal(false);
        expect(userLookupStub.called).to.equal(false);
    });


    it("should revoke the session when the immediately previous token is replayed after the grace period", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const previousToken = generateRefreshToken(sessionId);
        const currentToken = generateRefreshToken(sessionId);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: hashRefreshToken(currentToken),
                previousRefreshTokenHashes: [hashRefreshToken(previousToken)],
                lastUsedAt: new Date(Date.now() - 60 * 1000)
            })
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves({
            _id: sessionId
        });

        const userLookupStub = sinon.stub(User, "findById");

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(previousToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Refresh token reuse detected. Please login again.");

        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData] = updateStub.firstCall.args;

        expect(filter._id).to.equal(sessionId);
        expect(filter.revokedAt).to.equal(null);
        expect(updateData.$set.revokedAt).to.be.instanceOf(Date);
        expect(updateData.$set.revokeReason).to.equal("reuse_detected");
        expect(userLookupStub.called).to.equal(false);
    });


    it("should not revoke the session when another concurrent request already rotated the token", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        const tokenHash = hashRefreshToken(refreshToken);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: tokenHash,
                previousRefreshTokenHashes: []
            })
        });

        sinon.stub(User, "findById").resolves({
            _id: "user123", name: "Fazeel", email: "fazeel@example.com"
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves(null);

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(refreshToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("Invalid or expired refresh token. Please login again.");
        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData] = updateStub.firstCall.args;

        expect(filter.refreshTokenHash).to.equal(tokenHash);
        expect(updateData.$set).to.not.have.property("revokedAt");
        expect(updateData.$set).to.not.have.property("revokeReason");
    });


    it("should not consume a valid refresh token when the user no longer exists", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: hashRefreshToken(refreshToken),
                previousRefreshTokenHashes: []
            })
        });

        sinon.stub(User, "findById").resolves(null);

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves(null);

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(refreshToken);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).to.exist;
        expect(caughtError.statusCode).to.equal(401);
        expect(caughtError.message).to.equal("User no longer exists. Please login again.");

        expect(updateStub.called).to.equal(false);
    });


    it("should not consume a valid refresh token when signing the access token fails", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);

        sinon.stub(Session, "findOne").returns({
            select: sinon.stub().resolves({
                _id: sessionId,
                user: "user123",
                refreshTokenHash: hashRefreshToken(refreshToken),
                previousRefreshTokenHashes: []
            })
        });

        sinon.stub(User, "findById").resolves({
            _id: "user123", name: "Fazeel", email: "fazeel@example.com"
        });

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves(null);
        const originalSecret = process.env.ACCESS_TOKEN_SECRET;
        delete process.env.ACCESS_TOKEN_SECRET;

        /** @type {any} */ let caughtError;

        try {
            await refreshSession(refreshToken);
        } catch (error) {
            caughtError = error;
        } finally {
            process.env.ACCESS_TOKEN_SECRET = originalSecret;
        }

        expect(caughtError).to.exist;
        expect(updateStub.called).to.equal(false);
    });

});


describe("Auth Service - logoutSession", () => {

    afterEach(() => {
        sinon.restore();
    });

    it("should revoke the session using the verified session ID", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves({ _id: sessionId });

        await logoutSession(refreshToken);

        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData] = updateStub.firstCall.args;

        expect(filter).to.deep.equal({ _id: sessionId, revokedAt: null });
        expect(updateData.$set.revokedAt).to.be.instanceOf(Date);
        expect(updateData.$set.revokeReason).to.equal("logout");
    });

    it("should revoke the session with a token more than 51 rotations old", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const staleToken = generateRefreshToken(sessionId);

        for (let rotation = 0; rotation < 52; rotation += 1) {
            generateRefreshToken(sessionId);
        }

        const updateStub = sinon.stub(Session, "findOneAndUpdate").resolves({ _id: sessionId });

        await logoutSession(staleToken);

        expect(updateStub.calledOnce).to.equal(true);

        const [filter, updateData] = updateStub.firstCall.args;

        expect(filter).to.deep.equal({ _id: sessionId, revokedAt: null });
        expect(updateData.$set.revokedAt).to.be.instanceOf(Date);
        expect(updateData.$set.revokeReason).to.equal("logout");
    });

    it("should reject a tampered logout token without writing to the database", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        const replacementChar = refreshToken.endsWith("a") ? "b" : "a";
        const tamperedToken = `${refreshToken.slice(0, -1)}${replacementChar}`;
        const updateStub = sinon.stub(Session, "findOneAndUpdate");
        const infoStub = sinon.stub(logger, "info");

        await logoutSession(tamperedToken);

        expect(updateStub.called).to.equal(false);
        expect(infoStub.called).to.equal(false);
    });

    it("should do nothing when no refresh token is provided", async () => {
        const updateStub = sinon.stub(Session, "findOneAndUpdate");

        await logoutSession(undefined);

        expect(updateStub.called).to.equal(false);
    });

    it("should do nothing for a malformed refresh token", async () => {
        const updateStub = sinon.stub(Session, "findOneAndUpdate");

        await logoutSession("unknown-refresh-token");

        expect(updateStub.called).to.equal(false);
    });

    it("should not log logout when no session was revoked", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        sinon.stub(Session, "findOneAndUpdate").resolves(null);
        const infoStub = sinon.stub(logger, "info");

        await logoutSession(refreshToken);

        expect(infoStub.called).to.equal(false);
    });

    it("should log logout only after a session was actually revoked", async () => {
        const sessionId = new mongoose.Types.ObjectId().toString();
        const refreshToken = generateRefreshToken(sessionId);
        sinon.stub(Session, "findOneAndUpdate").resolves({ _id: sessionId });
        const infoStub = sinon.stub(logger, "info");

        await logoutSession(refreshToken);

        expect(infoStub.calledOnce).to.equal(true);
        expect(infoStub.firstCall.args[0]).to.deep.equal({ sessionId });
    });

});

describe("Auth Service - logoutAllSessions", () => {

    afterEach(() => {
        sinon.restore();
    });

    it("should revoke all active sessions for the user with the allowed logout reason", async () => {
        const updateManyStub = sinon.stub(Session, "updateMany").resolves({ modifiedCount: 2 });
        const infoStub = sinon.stub(logger, "info");

        const revokedCount = await logoutAllSessions("user123");

        expect(revokedCount).to.equal(2);
        expect(updateManyStub.calledOnce).to.equal(true);

        const [filter, update] = updateManyStub.firstCall.args;

        expect(filter).to.deep.equal({ user: "user123", revokedAt: null });
        expect(update.$set.revokedAt).to.be.instanceOf(Date);
        expect(update.$set.revokeReason).to.equal("logout");
        expect(infoStub.calledOnce).to.equal(true);
    });

    it("should not log when the user has no active sessions", async () => {
        sinon.stub(Session, "updateMany").resolves({ modifiedCount: 0 });
        const infoStub = sinon.stub(logger, "info");

        const revokedCount = await logoutAllSessions("user123");

        expect(revokedCount).to.equal(0);
        expect(infoStub.called).to.equal(false);
    });

});
