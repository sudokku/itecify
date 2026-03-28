import { defineConfig, env } from "prisma/config"
import dotenv from "dotenv"
import path from "node:path"

dotenv.config({ path: path.join(__dirname, "../../.env") })

export default defineConfig({
  schema: path.join(__dirname, "../server/prisma/schema.prisma"),
  datasource: {
    url: env("DATABASE_URL"),
  },
})
