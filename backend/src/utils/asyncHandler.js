// @ts-check

/**
 * @param {(req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => unknown} requestHandler
 * @returns {import("express").RequestHandler}
 */
const asyncHandler = (requestHandler) => {
    /** @type {import("express").RequestHandler} */
    const wrappedHandler = (req, res, next) => {
        Promise.resolve(requestHandler(req, res, next)).catch(next);
    };

    return wrappedHandler;
};

export { asyncHandler };
