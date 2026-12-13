# Ritmora Android com Expo

O cliente em `mobile/` usa componentes React Native e a API HTTPS do Ritmora. O navegador externo é usado para a autenticação Google e para abrir a política de privacidade.

O login Google usa uma sessão de autenticação do navegador com regresso ao esquema `gestao.ritmora.app://google`. O callback do servidor redireciona automaticamente para a app. Publica também a atualização do servidor para ativar este regresso. A dependência nativa `expo-web-browser` requer gerar e instalar uma nova compilação Android.

**Escolher mês** abre um popup com os 12 meses e navegação entre anos. Os formulários ajustam-se ao teclado e deslocam o campo ativo para a área visível, incluindo as notas com várias linhas.

Antes de distribuir, valida num dispositivo Android o login Google concluído e cancelado, a seleção de mês/ano e a escrita em notas, projeto, tarifas e campos de autenticação com o teclado aberto, em orientação vertical e horizontal.

No Windows, instala as dependências com `npm ci` nesta pasta e gera o projeto Android com `npx expo prebuild --platform android --no-install`. Configura o SDK Android e executa `gradlew.bat :app:assembleRelease :app:bundleRelease` na pasta gerada `android`. O plugin de assinatura procura a chave de upload existente na pasta privada `data/android-signing` do projeto.

Pacote `gestao.ritmora.app`, versão `1.0.7`, código de versão `11`. O cliente Android anterior em `android/` é o projeto TWA legado.
