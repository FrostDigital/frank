import { collections } from "@/lib/db";

export async function Migration8(){

    // Unique, sparse index on username (used for username + password login).
    // Usernames are stored lowercased so a plain unique index gives case-insensitive uniqueness.
    (await collections.user.collection()).createIndex({ username : 1}, { name : "username", unique : true, sparse : true })

    await collections.migration.create({ version : 8, date : new Date()})
}
