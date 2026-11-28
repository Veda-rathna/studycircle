import { NextAuthOptions, getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      username: string;
      role: Role;
      avatar?: string | null;
    };
  }

  interface User {
    id: string;
    name: string;
    email: string;
    username: string;
    role: Role;
    avatar?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    username: string;
    role: Role;
    avatar?: string | null;
  }
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email or Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const identifier = credentials?.identifier?.trim().toLowerCase();
        const password = credentials?.password;

        if (!identifier || !password) {
          return null;
        }

        const forwardedFor =
          (req?.headers?.["x-forwarded-for"] as string | undefined) || "local";
        const rate = checkRateLimit(
          `login:${forwardedFor}:${identifier}`,
          12,
          15 * 60 * 1000
        );
        if (!rate.allowed) {
          throw new Error("Too many login attempts. Please try again later.");
        }

        const user = await prisma.user.findFirst({
          where: {
            OR: [{ email: identifier }, { username: identifier }],
          },
        });

        if (!user || !user.isActive) {
          return null;
        }

        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          role: user.role,
          avatar: user.avatar,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.role = user.role;
        token.avatar = user.avatar ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id;
        session.user.username = token.username;
        session.user.role = token.role;
        session.user.avatar = token.avatar ?? null;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

/**
 * Fetches the authenticated user directly from SQLite and ensures the account is active.
 */
export async function getCurrentUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      groupId: true,
      group: {
        select: { id: true, name: true, category: true },
      },
      avatar: true,
      bio: true,
      examName: true,
      examDate: true,
      weeklyGoalLessons: true,
      weeklyGoalHours: true,
      isActive: true,
      totalXp: true,
      currentStreak: true,
      longestStreak: true,
      lastStreakDate: true,
      createdAt: true,
    },
  });

  if (!user || !user.isActive) {
    return null;
  }

  return user;
}

export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Unauthorized", status: 401 as const, user: null };
  }
  return { error: null, status: 200 as const, user };
}

export async function requireApiAdmin() {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Unauthorized", status: 401 as const, user: null };
  }
  if (user.role !== Role.ADMIN) {
    return { error: "Forbidden: Admin access required", status: 403 as const, user: null };
  }
  return { error: null, status: 200 as const, user };
}
