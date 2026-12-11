const fs = require('node:fs');

function optionsFor({ maxBusyTries = 0 } = {}) {
    return { recursive: true, force: true, maxRetries: maxBusyTries };
}

function remove(target, options, callback) {
    fs.rm(target, optionsFor(options), callback);
}

remove.sync = (target, options) => fs.rmSync(target, optionsFor(options));

module.exports = remove;
