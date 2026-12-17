import { verifyLoginChallenge } from "@/lib/login-verification";
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { LoginSchema } from '@/lib/validations';
import { comparePassword, signToken, setAuthCookie } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!(await verifyLoginChallenge(body?.captchaToken))) {
      return NextResponse.json({ error: "Conclua a verificação de segurança e tente novamente." }, { status: 400 });
    }
    
    // Validar corpo da requisição
    const result = LoginSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: 'Dados de login inválidos', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { email, password } = result.data;

    // Buscar usuário pelo e-mail
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'E-mail ou senha incorretos.' },
        { status: 401 }
      );
    }

    // Verificar se a senha está correta
    const passwordMatch = await comparePassword(password, user.passwordHash);
    if (!passwordMatch) {
      return NextResponse.json(
        { error: 'E-mail ou senha incorretos.' },
        { status: 401 }
      );
    }

    // Gerar token e salvar em cookie seguro
    const token = signToken({ userId: user.id, email: user.email });
    await setAuthCookie(token);

    return NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      googleAvatarUrl: user.googleAvatarUrl,
    }, { status: 200 });

  } catch (error) {
    console.error('Erro no login de usuário:', error);
    return NextResponse.json(
      { error: 'Erro interno do servidor.' },
      { status: 500 }
    );
  }
}
