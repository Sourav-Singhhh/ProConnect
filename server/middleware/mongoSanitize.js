"use strict";

/**
 * Express 5 compatible NoSQL injection sanitisation middleware.
 *
 * Replaces express-mongo-sanitize, which throws on Express 5 because it
 * assigns to req.query (read-only getter since Express 5).
 *
 * Sanitisation is performed in place on req.body, req.params, req.query,
 * and req.headers — same algorithm and coverage as express-mongo-sanitize.
 */

const TEST_REGEX = /^\$|\./;
const TEST_REGEX_WITHOUT_DOT = /^\$/;
const REPLACE_REGEX = /^\$|\./g;

const READ_ONLY_REQ_KEYS = new Set(["query"]);

function isPlainObject(obj) {
    return typeof obj === "object" && obj !== null;
}

function getTestRegex(allowDots) {
    return allowDots ? TEST_REGEX_WITHOUT_DOT : TEST_REGEX;
}

function withEach(target, cb) {
    (function act(obj) {
        if (Array.isArray(obj)) {
            obj.forEach(act);
        } else if (isPlainObject(obj)) {
            Object.keys(obj).forEach(function (key) {
                const val = obj[key];
                const resp = cb(obj, val, key);
                if (resp.shouldRecurse) {
                    act(obj[resp.key || key]);
                }
            });
        }
    })(target);
}

function has(target, allowDots) {
    const regex = getTestRegex(allowDots);

    let hasProhibited = false;
    withEach(target, function (obj, val, key) {
        if (regex.test(key)) {
            hasProhibited = true;
            return { shouldRecurse: false };
        }
        return { shouldRecurse: true };
    });

    return hasProhibited;
}

function _sanitize(target, options) {
    const regex = getTestRegex(options.allowDots);

    let isSanitized = false;
    let replaceWith = null;
    const dryRun = Boolean(options.dryRun);
    if (!regex.test(options.replaceWith) && options.replaceWith !== ".") {
        replaceWith = options.replaceWith;
    }

    withEach(target, function (obj, val, key) {
        let shouldRecurse = true;

        if (regex.test(key)) {
            isSanitized = true;
            if (dryRun) {
                return {
                    shouldRecurse: shouldRecurse,
                    key: key
                };
            }
            delete obj[key];
            if (replaceWith) {
                key = key.replace(REPLACE_REGEX, replaceWith);
                if (
                    key !== "__proto__" &&
                    key !== "constructor" &&
                    key !== "prototype"
                ) {
                    obj[key] = val;
                }
            } else {
                shouldRecurse = false;
            }
        }

        return {
            shouldRecurse: shouldRecurse,
            key: key
        };
    });

    return {
        isSanitized,
        target
    };
}

function sanitize(target, options = {}) {
    return _sanitize(target, options).target;
}

function cloneValue(value) {
    if (typeof structuredClone === "function") {
        return structuredClone(value);
    }
    return JSON.parse(JSON.stringify(value));
}

function getQueryPropertyDescriptor(req) {
    let current = req;
    while (current) {
        const descriptor = Object.getOwnPropertyDescriptor(current, "query");
        if (descriptor) {
            return descriptor;
        }
        current = Object.getPrototypeOf(current);
    }
    return null;
}

function isExpress5ReadOnlyQuery(req) {
    const descriptor = getQueryPropertyDescriptor(req);
    return Boolean(descriptor && typeof descriptor.get === "function" && !descriptor.set);
}

function installSanitizedQuery(req, options) {
    const rawQuery = req.query;
    if (!rawQuery || typeof rawQuery !== "object") {
        return false;
    }

    const queryCopy = cloneValue(rawQuery);
    const { target, isSanitized } = _sanitize(queryCopy, options);

    Object.defineProperty(req, "query", {
        configurable: true,
        enumerable: true,
        writable: true,
        value: target
    });

    return isSanitized;
}

function canAssignReqKey(req, key) {
    if (key === "query" && isExpress5ReadOnlyQuery(req)) {
        return false;
    }
    const descriptor = Object.getOwnPropertyDescriptor(req, key);
    if (!descriptor) {
        return true;
    }
    return Boolean(descriptor.writable);
}

/**
 * @param {{replaceWith?: string, onSanitize?: function, dryRun?: boolean, allowDots?: boolean}} options
 * @returns {function}
 */
function middleware(options = {}) {
    const hasOnSanitize = typeof options.onSanitize === "function";
    return function mongoSanitize(req, res, next) {
        ["body", "params", "headers", "query"].forEach(function (key) {
            if (!req[key]) {
                return;
            }

            if (key === "query" && isExpress5ReadOnlyQuery(req)) {
                const isSanitized = installSanitizedQuery(req, options);
                if (isSanitized && hasOnSanitize) {
                    options.onSanitize({ req, key });
                }
                return;
            }

            const { target, isSanitized } = _sanitize(req[key], options);

            // Express 5: req.query is a getter that returns a fresh object per access.
            // It is handled above via defineProperty; other keys mutate/assign in place.
            if (canAssignReqKey(req, key)) {
                req[key] = target;
            }

            if (isSanitized && hasOnSanitize) {
                options.onSanitize({
                    req,
                    key
                });
            }
        });
        next();
    };
}

module.exports = middleware;
module.exports.sanitize = sanitize;
module.exports.has = has;
