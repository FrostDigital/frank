import { dbCollection } from '../src/lib/constants';
import 'dotenv/config'

import getClientPromise from '../src/lib/mongodb';
import { v4 as uuidv4 } from "uuid";
import { Command } from 'commander'
import { PasswordSchema, User, UsernameSchema } from '../src/models/user';
import { hashPassword } from '../src/lib/password';
const program = new Command();

program
  .name('frank-cli')
  .description('CLI to manage your Frank installation')
  .version('0.0.2');

program.command('user-create')
  .description('Creates a new user')
  .argument('<email>', 'E-mail of user')
  .argument('<name>', 'Name of user')
  .argument('<role>', 'Role of user')
  .option('--password <password>', 'Set a password and configure the user for username + password login (min 8 chars). Requires AUTH_PASSWORD_LOGIN=true on the server.')
  .option('--username <username>', 'Optional username (3-50 chars, a-z 0-9 . _ -) for password login')
  .action(async (email, name, role, options) => {
    if (!["admin", "user"].includes(role)) {
      console.log("Invalid role: admin|user");
      process.exit();
    }
    const client = await getClientPromise();
    const user: User & { passwordHash?: string } = {
      userId: uuidv4(),
      email: email.toLowerCase(),
      role,
      name,
      enabled: true,
      type: "user"
    }
    const existingUser = await client.db().collection(dbCollection.user).findOne({ email: user.email });
    if (existingUser) {
      console.error("User already exists");
      process.exit(1);
    }

    if (options.username) {
      const parsed = UsernameSchema.safeParse(options.username)
      if (!parsed.success) {
        console.error("Invalid username: " + parsed.error.errors.map(e => e.message).join(", "));
        process.exit(1);
      }
      const taken = await client.db().collection(dbCollection.user).findOne({ $or: [{ username: parsed.data }, { email: parsed.data }] });
      if (taken) {
        console.error("Username is already taken");
        process.exit(1);
      }
      user.username = parsed.data
    }

    if (options.password) {
      const parsed = PasswordSchema.safeParse(options.password)
      if (!parsed.success) {
        console.error("Invalid password: " + parsed.error.errors.map(e => e.message).join(", "));
        process.exit(1);
      }
      user.authMethod = "password"
      user.passwordHash = await hashPassword(parsed.data)
    } else {
      user.authMethod = "otp"
    }

    await client.db().collection(dbCollection.user).insertOne(user);
    console.log("User created");
    const { passwordHash, ...publicUser } = user
    console.log(JSON.stringify(publicUser, null, 2))
    process.exit();

  });

program.command('user-set-password')
  .description('Sets (or resets) a password for an existing user and configures the user for username + password login')
  .argument('<email>', 'E-mail of user')
  .argument('<password>', 'New password (min 8 chars)')
  .option('--username <username>', 'Optional username (3-50 chars, a-z 0-9 . _ -)')
  .action(async (email, password, options) => {
    const parsedPassword = PasswordSchema.safeParse(password)
    if (!parsedPassword.success) {
      console.error("Invalid password: " + parsedPassword.error.errors.map(e => e.message).join(", "));
      process.exit(1);
    }

    const client = await getClientPromise();
    const users = client.db().collection(dbCollection.user)
    const user = await users.findOne({ email: email.toLowerCase(), type: "user" });
    if (!user) {
      console.error("User not found");
      process.exit(1);
    }

    const $set: Record<string, any> = {
      authMethod: "password",
      passwordHash: await hashPassword(parsedPassword.data),
    }

    if (options.username) {
      const parsed = UsernameSchema.safeParse(options.username)
      if (!parsed.success) {
        console.error("Invalid username: " + parsed.error.errors.map(e => e.message).join(", "));
        process.exit(1);
      }
      const taken = await users.findOne({ $or: [{ username: parsed.data }, { email: parsed.data }], userId: { $ne: user.userId } });
      if (taken) {
        console.error("Username is already taken");
        process.exit(1);
      }
      $set.username = parsed.data
    }

    await users.updateOne({ userId: user.userId }, { $set });
    console.log("Password set for " + user.email + ". Remember to enable AUTH_PASSWORD_LOGIN=true on the server.");
    process.exit();
  });

program.parse();
