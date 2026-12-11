const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
function gsonFixtureJar(){
    const file='modules-2/files-2.1/com.google.code.gson/gson/2.2.4/a60a5e993c98c864010053cb901b7eab25306568/gson-2.2.4.jar';
    for(const candidate of [process.env.CATFOOD_GSON_JAR,path.join(os.homedir(),'.gradle/caches',file),path.resolve(__dirname,'../../../forge-api/.gradle-home/caches',file)])if(candidate&&fs.existsSync(candidate))return candidate;
    throw Error('Chat fixtures require Gson 2.2.4; set CATFOOD_GSON_JAR to its jar');
}
module.exports={gsonFixtureJar};
