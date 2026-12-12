const { build } = require('../package.json');

module.exports = {
    ...build,
    directories: { ...build.directories, output: 'release/editor' },
    portable: { artifactName: 'Catfood-Editor-${version}-portable.exe' },
    extraResources: build.extraResources
        .filter(({ to }) => to.startsWith('local-debugger/') || to.startsWith('licenses/'))
        .map((resource) =>
            resource.to === 'local-debugger/luajit.exe'
                ? { ...resource, from: 'output/standalone-luajit/luajit.exe' }
                : resource,
        ),
};
