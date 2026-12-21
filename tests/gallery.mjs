import assert from "node:assert/strict"
import {available} from "../utils/gallery.mjs"
const item={collection:"0x"+"ab".repeat(20),id:"98765432109876543210",name:"Test"}
const alias={...item,collection:"0x"+"AB".repeat(20)}
assert.deepEqual(available([item,alias,{...item,id:"-1"}],[]),[item])
assert.deepEqual(available([item],[alias]),[])
assert.equal(available([item,{...item,collection:"0x"+"aa".repeat(20)}],[]).length,2)
console.log("Gallery checks passed")
