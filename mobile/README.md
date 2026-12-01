# Ritmora Android com Expo

O cliente em `mobile/` usa componentes React Native e a API HTTPS do Ritmora. O navegador externo é usado para a autenticação Google e para abrir a política de privacidade.

No Windows, instala as dependências com `npm ci` nesta pasta e gera o projeto Android com `npx expo prebuild --platform android --no-install`. Configura o SDK Android e executa `gradlew.bat :app:assembleRelease :app:bundleRelease` na pasta gerada `android`. O plugin de assinatura procura a chave de upload existente na pasta privada `data/android-signing` do projeto.

Pacote `gestao.ritmora.app`, versão `1.0.7`, código de versão `11`. O cliente Android anterior em `android/` é o projeto TWA legado.
