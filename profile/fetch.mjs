import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url)))
const token = process.env.GITHUB_TOKEN
const useCli = process.argv.includes('--gh')
if (!token && !useCli) {
  console.log('No GITHUB_TOKEN. Keeping the previous snapshot. Use --gh locally with GitHub CLI.')
  process.exit(0)
}

const query = `query Profile($login:String!, $cursor:String) {
  user(login:$login) {
    followers {totalCount}
    contributionsCollection {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {contributionDays {date contributionCount contributionLevel weekday}}
      }
    }
    repositories(first:100, after:$cursor, privacy:PUBLIC, ownerAffiliations:[OWNER], isFork:false) {
      pageInfo {hasNextPage endCursor}
      nodes {
        stargazerCount
        languages(first:30, orderBy:{field:SIZE,direction:DESC}) {
          edges {size node {name color}}
        }
      }
    }
  }
}`
async function request(cursor) {
  const body = JSON.stringify({ query, variables: { login: username, cursor } })
  let result
  if (useCli) {
    result = JSON.parse(
      execFileSync('gh', ['api', 'graphql', '--input', '-'], { input: body, maxBuffer: 8e6 }),
    )
  } else {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body,
    })
    if (!res.ok) throw Error('GraphQL HTTP ' + res.status)
    result = await res.json()
  }
  if (result.errors?.length) throw Error(JSON.stringify(result.errors))
  return result.data.user
}

const user = await request(null)
const activity = user.contributionsCollection
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
const days = activity.contributionCalendar.weeks.flatMap((w) =>
  w.contributionDays.map((d) => ({
    date: d.date,
    count: d.contributionCount,
    level: levels.indexOf(d.contributionLevel),
  })),
)
const languages = new Map()
let stars = 0,
  repos = 0,
  page = user.repositories
while (true) {
  for (const repo of page.nodes) {
    repos++
    stars += repo.stargazerCount
    for (const { size, node } of repo.languages.edges) {
      const lang = languages.get(node.name) ?? { ...node, size: 0 }
      lang.size += size
      languages.set(node.name, lang)
    }
  }
  if (!page.pageInfo.hasNextPage) break
  page = (await request(page.pageInfo.endCursor)).repositories
}
if (days.length < 365 || days.some((d) => d.level < 0)) throw Error('Incomplete contribution calendar')
const data = {
  commits: activity.totalCommitContributions,
  prs: activity.totalPullRequestContributions,
  issues: activity.totalIssueContributions,
  stars,
  repos,
  followers: user.followers.totalCount,
  total: activity.contributionCalendar.totalContributions,
  days,
  languages: [...languages.values()].sort((a, b) => b.size - a.size),
}
await mkdir(new URL('data/', import.meta.url), { recursive: true })
await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify(data))
console.log('Received', days.length, 'days and', repos, 'public source repositories')
