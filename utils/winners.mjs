// Both contracts advance the next write slot after recording each draw.
export function latestWinners(rows, next) {
  const results = []
  for (let offset = 1; offset <= rows.length && results.length < 3; offset++) {
    const row = rows[(Number(next) + rows.length - offset) % rows.length]
    if (row?.[0] && row[2] && !/^0x0{40}$/i.test(row[0]) && !/^0x0{40}$/i.test(row[2])) results.push(row)
  }
  return results
}

export async function readWinners(contract, from) {
  const blockTag = await contract.provider.getBlockNumber()
  const [rows, next] = await Promise.all([
    contract.fetchEndedRaffles({ from, blockTag }),
    contract.endRaffleIndex({ blockTag })
  ])
  return latestWinners(rows, next.toNumber())
}
