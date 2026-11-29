# Ritmora: Gestão de Tempo

Calendário de trabalho para horas extra, férias e dias freelance. Cada conta tem os seus próprios registos.

## Arrancar com Neon

Requer Node.js 22.13 ou superior. No painel do Neon, abre **Connect** e copia a URL PostgreSQL da base de dados escolhida. Cola as duas URLs da mesma branch e base de dados em `.env`:

```dotenv
DATABASE_URL=postgresql://UTILIZADOR:PASSWORD@HOST-pooler/BASE_DE_DADOS?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://UTILIZADOR:PASSWORD@HOST/BASE_DE_DADOS?sslmode=require
```

O servidor usa `DATABASE_URL`. A migração e a importação dão preferência a `DATABASE_URL_UNPOOLED`, com recurso a `DATABASE_URL` quando a ligação direta está por preencher.

O ficheiro `.env` está excluído do Git. O exemplo `.env.example` pode ser partilhado.

```powershell
npm ci
npm run db:migrate
npm start
```

Abre http://127.0.0.1:3000. O esquema da aplicação é `ritmo`. O comando de migração pode ser repetido e deve correr com um utilizador PostgreSQL autorizado a criar o esquema.

### Importar contas e registos locais

Se já usavas o Ritmo com SQLite, para a versão antiga antes de importar. Depois de executar `npm run db:migrate`, corre este comando antes de criar contas no Neon:

```powershell
npm run db:import-sqlite
```

Por defeito lê `data/ritmo.sqlite`. Para outro ficheiro usa `npm run db:import-sqlite -- "caminho/ritmo.sqlite"`. O destino tem de estar vazio. São preservados os IDs, os hashes das palavras-passe, as tarifas e os registos. As sessões antigas ficam no SQLite, pelo que é necessário voltar a entrar. A importação não altera o ficheiro de origem.

## Registos

- **Horas extra** — escolhe um dia e indica horas e minutos.
- **Férias** — indica a data inicial e final. O total conta dias corridos, incluindo fins de semana.
- **Freelance** — indica um dia ou intervalo e, opcionalmente, o projeto. O total mensal conta cada dia uma vez, mesmo com vários projetos no mesmo dia. O resumo por projeto conta os dias de cada projeto separadamente.
- Seleciona um dia no calendário para ver os registos. Abre um registo para o editar ou eliminar.

## Estrutura MVC

- `models/` gere PostgreSQL, contas, sessões e registos.
- `controllers/` valida os pedidos e coordena a resposta da API.
- `views/` serve a interface de `public/`.

No calendário, usa **Mês anterior**, **Mês seguinte** ou **Escolher mês** para consultar o histórico. **Hoje** volta ao dia atual. As setas do teclado percorrem os dias e Enter ou Espaço abre a agenda do dia em foco.

## Tarifas e valores a receber

Em **Perfil**, define a tarifa de hora extra em euros por hora e a mão de obra em euros por dia. O resumo usa a tarifa de hora extra atual para o mês consultado. No freelance, podes indicar um preço fixo por trabalho. Esse valor entra no mês de início. Se deixares o campo em branco, a tarifa diária disponível quando guardas é associada ao registo, e cada dia entra no seu mês. Trabalhos anteriores sem preço podem ser abertos e editados.


## Roteiro

| Funcionalidade | Estado |
| --- | --- |
| Calendário mensal | Implementada |
| Registo de horas extra | Implementada |
| Registo de férias | Implementada |
| Gestão de trabalho freelance | Implementada |
| Contas individuais | Implementada |
| Gestão de turnos | Proposta futura |
| Banco de horas | Proposta futura |
| Cálculo da remuneração de horas extra | Proposta futura |
| Feriados nacionais | Proposta futura |
| Gestão de faltas e folgas | Proposta futura |
| Exportação PDF/Excel | Proposta futura |
| Gestão de múltiplos empregos | Proposta futura |
| Estatísticas anuais | Proposta futura |
| Sincronização entre dispositivos | Proposta futura |

O Ritmora já estima o valor das horas extra pela tarifa fixa do perfil. A proposta de cálculo da remuneração refere-se a regras adicionais que ainda estão por definir.

Os registos já podem ser consultados em vários dispositivos com a mesma conta e ligação à Internet. A proposta de sincronização contempla funcionalidades adicionais por definir, como trabalhar offline e sincronizar quando a ligação voltar. O tema é guardado no navegador.


## Autenticação JWT

O servidor requer `JWT_SECRET` com 32 bytes aleatórios em hexadecimal. Para gerar uma chave para o ambiente de destino:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Na Vercel, guarda a chave como **Secret** para Production antes de publicar a atualização. Usa chaves distintas nos restantes ambientes. A atualização e a rotação da chave exigem um novo início de sessão. Os JWT expiram em sete dias e o logout revoga a sessão no PostgreSQL.

## Ficha Google Play (pt-PT)

**Nome** — Ritmora: Gestão de Tempo

**Descrição curta** — Regista horas extra, férias e trabalho freelance num calendário mensal.

**Descrição completa**

Organiza o teu tempo de trabalho no Ritmora. Regista horas extra, férias e dias freelance e consulta tudo no calendário mensal.

Define a tarifa de horas extra e a diária de mão de obra. Nos trabalhos freelance, indica um valor total ou usa a diária do perfil. Consulta os dias por projeto e estima quanto tens a receber no mês.

Cada conta tem os seus próprios registos. Podes escolher o modo escuro no perfil.

Usa o ícone Ritmora e capturas reais do calendário, do registo diário e do resumo mensal quando existir uma versão Android para publicar.

## Entrar com Google

Cria um cliente OAuth do tipo **Web application** no Google Cloud. Adiciona o callback exato aos **Authorized redirect URIs**:

- Local — `http://127.0.0.1:3000/api/auth/google/callback`
- Produção — `https://ritmo-topaz-one.vercel.app/api/auth/google/callback`

Em cada ambiente configura `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI`. Executa `npm run db:migrate` para adicionar a identidade Google à base. Se a app OAuth estiver em teste, adiciona as contas autorizadas na configuração da Google.

A primeira entrada cria uma conta quando o email está disponível. Uma conta existente com palavra-passe continua a entrar por email e palavra-passe. A identidade Google é associada pelo identificador estável do Google, nunca só por coincidência de email.
