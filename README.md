# Ritmo

Calendário de trabalho para horas extra, férias e dias freelance. Cada conta tem os seus próprios registos.

## Arrancar

Requer Node.js 22.13 ou superior. Na pasta onde se encontra este ficheiro, executa:

```powershell
npm start
```

Abre http://127.0.0.1:3000 e cria uma conta. A aplicação guarda os dados em `data/ritmo.sqlite`. Mantém a pasta `data` para conservar contas e registos. Por defeito, o servidor só aceita ligações a partir deste computador.

## Registos

- **Horas extra** — escolhe um dia e indica horas e minutos.
- **Férias** — indica a data inicial e final. O total conta dias corridos, incluindo fins de semana.
- **Freelance** — indica um dia ou intervalo e, opcionalmente, o projeto. O total mensal conta cada dia uma vez, mesmo com vários projetos no mesmo dia. O resumo por projeto conta os dias de cada projeto separadamente.
- Seleciona um dia no calendário para ver os registos. Abre um registo para o editar ou eliminar.

## Estrutura MVC

- `models/` gere SQLite, contas, sessões e registos.
- `controllers/` valida os pedidos e coordena a resposta da API.
- `views/` serve a interface de `public/`.

No calendário, usa **Mês anterior**, **Mês seguinte** ou **Escolher mês** para consultar o histórico. **Hoje** volta ao dia atual. As setas do teclado percorrem os dias e Enter ou Espaço abre a agenda do dia em foco.

## Tarifas e valores a receber

Em **Perfil**, define a tarifa de hora extra em euros por hora e a mão de obra em euros por dia. O resumo usa a tarifa de hora extra atual para o mês consultado. No freelance, podes indicar um preço fixo por trabalho. Esse valor entra no mês de início. Se deixares o campo em branco, a tarifa diária disponível quando guardas é associada ao registo, e cada dia entra no seu mês. Trabalhos anteriores sem preço podem ser abertos e editados.
