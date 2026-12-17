import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { MaintenanceScheduleService } from '@/services/maintenance-schedule-service';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const { id } = await params;
    return NextResponse.json(await MaintenanceScheduleService.history(id, user.id), { status: 200 });
  } catch (error: any) {
    console.error('Erro ao listar histórico do lembrete:', error);
    const status = error.message?.includes('autorizado') ? 403 : 500;
    return NextResponse.json({ error: error.message || 'Erro ao carregar o histórico.' }, { status });
  }
}
