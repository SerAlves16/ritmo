# Ritmo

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
