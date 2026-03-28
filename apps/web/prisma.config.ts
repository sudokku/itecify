import { defineConfig, env } from "prisma/config"
import path from "node:path"

export default defineConfig({
  schema: path.join(__dirname, "../server/prisma/schema.prisma"),
  datasource: {
    url: env("DATABASE_URL"),
  },
})
