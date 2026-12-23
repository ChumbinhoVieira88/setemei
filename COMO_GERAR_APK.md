# Gerar o APK do Setemei (Android)

O APK é compilado nos servidores da Expo (EAS Build), por isso não precisas de Android Studio.
Precisas só de Node.js instalado e de uma conta grátis em https://expo.dev/signup.

1. Descompacta o `setemei.zip` numa pasta e abre um terminal nessa pasta.
2. Corre:

   ```
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile preview
   ```

3. Na primeira vez pergunta se queres criar o projeto na Expo e gerar uma chave Android: responde **Y** às duas.
4. Demora ~10–15 min. No fim aparece um link e um QR code: abre-o no telemóvel, descarrega o `.apk` e instala
   (o Android pede para permitir "instalar apps desconhecidas" — é normal para apps fora da Play Store).

O APK já tem o modo online (Supabase) ligado.
