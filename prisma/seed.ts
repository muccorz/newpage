import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME ?? "admin";
  const password = process.env.ADMIN_PASSWORD ?? "change-me";
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.user.updateMany({
    where: {
      username: {
        not: username
      }
    },
    data: {
      isAdmin: false
    }
  });

  await prisma.user.upsert({
    where: { username },
    update: { passwordHash, isAdmin: true },
    create: { username, passwordHash, isAdmin: true }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
