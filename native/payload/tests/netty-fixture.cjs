const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
function nettyFixtureJar(){
    const candidates=[process.env.CATFOOD_NETTY_JAR,...[path.join(os.homedir(),'.gradle/caches'),path.resolve(__dirname,'../../../forge-api/.gradle-home/caches')].map(root=>path.join(root,'modules-2/files-2.1/io.netty/netty-all/4.0.23.Final/294104aaf1781d6a56a07d561e792c5d0c95f45/netty-all-4.0.23.Final.jar'))];
    for(const file of candidates)if(file&&fs.existsSync(file))return file;
    throw Error('Packet fixtures require Netty 4.0.23.Final; set CATFOOD_NETTY_JAR to its netty-all jar');
}
module.exports={nettyFixtureJar};
