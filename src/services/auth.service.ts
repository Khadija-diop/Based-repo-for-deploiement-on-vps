import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { EmailAlreadyUsedError, InvalidCredentialsError } from "../errors";
import { userRepository } from "../repositories/user.repository";

const PG_UNIQUE_VIOLATION = "23505";

// Hash factice : permet de faire le même travail (argon2.verify) que l'email
// existe ou non, pour ne pas révéler l'existence d'un compte par le temps de réponse.
const dummyHash = argon2.hash("dummy-password-for-timing-only");

export const authService = {
  async signup(email: string, password: string): Promise<{ id: string; email: string }> {
    const existing = await userRepository.findByEmail(email);
    if (existing) throw new EmailAlreadyUsedError();

    const passwordHash = await argon2.hash(password);

    try {
      // isAdmin n'est jamais pris en entrée : un compte créé par signup n'est jamais admin
      const user = await userRepository.create({ email, passwordHash });
      return { id: user.id, email: user.email };
    } catch (err: any) {
      if (err?.driverError?.code === PG_UNIQUE_VIOLATION) throw new EmailAlreadyUsedError();
      throw err;
    }
  },

  async login(email: string, password: string) {
    const user = await userRepository.findByEmail(email);
    const hash = user?.passwordHash ?? (await dummyHash);
    const passwordOk = await argon2.verify(hash, password).catch(() => false);
    if (!user || !passwordOk) throw new InvalidCredentialsError();

    const token = jwt.sign({ email: user.email, isAdmin: user.isAdmin }, config.jwtSecret, {
      algorithm: "HS256",
      subject: user.id,
      expiresIn: config.jwtExpiresIn as jwt.SignOptions["expiresIn"],
    });

    return { token, user: { id: user.id, email: user.email, isAdmin: user.isAdmin } };
  },
};
