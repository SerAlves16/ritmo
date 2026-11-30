const { withAppBuildGradle } = require('expo/config-plugins');
module.exports = config => withAppBuildGradle(config, config => {
  const source = config.modResults.contents.replaceAll('\r\n', '\n');
  if (source.includes('def ritmoraSigningFile')) return config;
  const release = /            \/\/ Caution! In production[^\n]*\n            \/\/ see[^\n]*\n            signingConfig signingConfigs.debug/;
  if (!release.test(source)) throw Error('O template Gradle de assinatura mudou.');
  config.modResults.contents = source.replace('android {', `def ritmoraSigningFile = rootProject.file('../../data/android-signing/release.properties')
def ritmoraSigning = new Properties()
if (ritmoraSigningFile.isFile()) {
    ritmoraSigningFile.withInputStream { ritmoraSigning.load(it) }
}

android {`).replace('    signingConfigs {', `    signingConfigs {
        release {
            if (ritmoraSigningFile.isFile()) {
                storeFile new File(ritmoraSigningFile.parentFile, 'ritmora-upload.p12')
                storeType 'PKCS12'
                storePassword ritmoraSigning.getProperty('storePassword')
                keyAlias 'ritmora-upload'
                keyPassword ritmoraSigning.getProperty('storePassword')
            }
        }`).replace(release, '            signingConfig signingConfigs.release')
    .replace('    defaultConfig {', `    defaultConfig {
        externalNativeBuild {
            cmake { arguments '-DCMAKE_OBJECT_PATH_MAX=170' }
        }`);
  return config;
});
