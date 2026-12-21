import assert from "node:assert/strict"
import { latestWinners } from "../utils/winners.mjs"
const rows = Array.from({length:10},(_,i)=>["nft",i,"same winner"])
for (const [next,expected] of [[8,[7,6,5]],[7,[6,5,4]],[0,[9,8,7]],[1,[0,9,8]],[10,[9,8,7]]])
  assert.deepEqual(latestWinners(rows,next).map(r=>r[1]),expected)
const zero="0x"+"0".repeat(40)
assert.deepEqual(latestWinners([[zero,1,"x"],rows[0],["y",2,zero]],3),[rows[0]])
assert.deepEqual(latestWinners([],0),[])
console.log("Winner order passed")
