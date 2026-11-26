-- ===========================================================================
-- Indispense Fix — políticas de escrita para o fluxo da demo + Realtime
--
-- NÃO cria tabelas. Só ACRESCENTA políticas (RLS) para que síndico e
-- prestador consigam gravar a parte deles do fluxo direto do navegador,
-- e liga o Realtime nas tabelas que as telas acompanham ao vivo.
--
-- Pode rodar mais de uma vez (cada política só é criada se ainda não existir).
-- Onde rodar: Supabase → SQL Editor → New query → colar → Run.
--
-- Regras (o que continua SÓ com o admin): decidir contestação, aprovar/
-- reprovar cadastro, ler auditoria. Síndico e prestador só mexem em
-- pedidos dos quais participam.
-- ===========================================================================

-- Função auxiliar: perfil de QUALQUER usuário (security definer: a política
-- precisa saber se o destinatário de uma notificação é admin, mesmo que o
-- remetente não consiga ler o perfil dele).
create or replace function public.perfil_de(uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$ select perfil::text from public.perfis where id = uid $$;

revoke all on function public.perfil_de(uuid) from public;
grant execute on function public.perfil_de(uuid) to authenticated;

do $$
declare
  p record;
begin
  for p in
    select * from (values
      -- ---------------------------------------------------------------- pedidos
      ('pedidos', 'demo_sindico_atualiza_proprios', 'update',
        'sindico_id = auth.uid()', 'sindico_id = auth.uid()'),

      -- ------------------------------------------------------------- pagamentos
      ('pagamentos', 'demo_sindico_cria_pagamento', 'insert',
        null, 'exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.sindico_id = auth.uid())'),
      ('pagamentos', 'demo_sindico_atualiza_pagamento', 'update',
        'exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.sindico_id = auth.uid())',
        'exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.sindico_id = auth.uid())'),

      -- ------------------------------------------------- linha do tempo do dinheiro
      ('eventos_pagamento', 'demo_participantes_leem_eventos', 'select',
        'exists (select 1 from public.pagamentos pg join public.pedidos pe on pe.id = pg.pedido_id where pg.id = pagamento_id and (pe.sindico_id = auth.uid() or pe.prestador_id = auth.uid()))', null),
      ('eventos_pagamento', 'demo_participantes_gravam_eventos', 'insert',
        null, 'exists (select 1 from public.pagamentos pg join public.pedidos pe on pe.id = pg.pedido_id where pg.id = pagamento_id and (pe.sindico_id = auth.uid() or pe.prestador_id = auth.uid()))'),

      -- ----------------------------------------------------------------- laudos
      ('laudos', 'demo_participantes_leem_laudo', 'select',
        'exists (select 1 from public.pedidos pe where pe.id = pedido_id and (pe.sindico_id = auth.uid() or pe.prestador_id = auth.uid()))', null),
      ('laudos', 'demo_prestador_envia_laudo', 'insert',
        null, 'prestador_id = auth.uid() and exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.prestador_id = auth.uid())'),
      ('laudos', 'demo_prestador_corrige_laudo', 'update',
        'prestador_id = auth.uid()', 'prestador_id = auth.uid()'),

      -- ----------------------------------------------------------- contestações
      ('contestacoes', 'demo_participantes_leem_contestacao', 'select',
        'aberta_por = auth.uid() or exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.prestador_id = auth.uid())', null),

      -- ------------------------------------------------------------- avaliações
      ('avaliacoes', 'demo_participantes_leem_avaliacao', 'select',
        'prestador_id = auth.uid() or exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.sindico_id = auth.uid())', null),
      ('avaliacoes', 'demo_sindico_avalia', 'insert',
        null, 'exists (select 1 from public.pedidos pe where pe.id = pedido_id and pe.sindico_id = auth.uid() and pe.prestador_id = avaliacoes.prestador_id)'),

      -- ----------------------------------------------------------- notificações
      -- pode avisar: a si mesmo, o admin, ou a outra parte de um pedido em comum
      ('notificacoes', 'demo_participantes_notificam', 'insert',
        null, 'usuario_id = auth.uid() or public.perfil_de(usuario_id) = ''admin'' or exists (select 1 from public.pedidos pe where (pe.sindico_id = auth.uid() and pe.prestador_id = usuario_id) or (pe.prestador_id = auth.uid() and pe.sindico_id = usuario_id))'),
      ('notificacoes', 'demo_marca_propria_como_lida', 'update',
        'usuario_id = auth.uid()', 'usuario_id = auth.uid()'),

      -- ------------------------------------------------------------ condomínios
      ('condominios', 'demo_sindico_le_condominio', 'select', 'sindico_id = auth.uid()', null),
      ('condominios', 'demo_sindico_cria_condominio', 'insert', null, 'sindico_id = auth.uid()'),
      ('condominios', 'demo_sindico_atualiza_condominio', 'update', 'sindico_id = auth.uid()', 'sindico_id = auth.uid()'),

      -- ------------------------------------------- cadastro de conta nova (signUp)
      -- ninguém se cadastra como admin
      ('perfis', 'demo_cria_proprio_perfil', 'insert', null, 'id = auth.uid() and perfil in (''sindico'', ''prestador'')'),
      ('perfis', 'demo_atualiza_proprio_perfil', 'update', 'id = auth.uid()', 'id = auth.uid() and perfil in (''sindico'', ''prestador'')'),
      -- prestador nasce "pendente" e não consegue se aprovar
      ('prestadores', 'demo_cria_proprio_prestador', 'insert', null, 'id = auth.uid() and status_verificacao = ''pendente'''),
      ('prestadores', 'demo_reenvia_proprio_cadastro', 'update', 'id = auth.uid()', 'id = auth.uid() and status_verificacao = ''pendente'''),
      ('verificacoes', 'demo_le_propria_verificacao', 'select', 'prestador_id = auth.uid()', null),
      ('verificacoes', 'demo_envia_propria_verificacao', 'insert', null, 'prestador_id = auth.uid() and status = ''pendente'''),
      ('verificacoes', 'demo_reenvia_propria_verificacao', 'update', 'prestador_id = auth.uid()', 'prestador_id = auth.uid() and status = ''pendente'''),
      ('certificados', 'demo_le_proprios_certificados', 'select', 'prestador_id = auth.uid()', null),
      ('certificados', 'demo_envia_proprios_certificados', 'insert', null, 'prestador_id = auth.uid()'),
      ('certificados', 'demo_atualiza_proprios_certificados', 'update', 'prestador_id = auth.uid()', 'prestador_id = auth.uid()'),
      ('referencias', 'demo_le_proprias_referencias', 'select', 'prestador_id = auth.uid()', null),
      ('referencias', 'demo_envia_proprias_referencias', 'insert', null, 'prestador_id = auth.uid()'),
      ('referencias', 'demo_atualiza_proprias_referencias', 'update', 'prestador_id = auth.uid()', 'prestador_id = auth.uid()')
    ) as t(tabela, nome, comando, usando, checando)
  loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = p.tabela and policyname = p.nome) then
      execute format(
        'create policy %I on public.%I for %s to authenticated %s %s',
        p.nome, p.tabela, p.comando,
        case when p.usando is null then '' else 'using (' || p.usando || ')' end,
        case when p.checando is null then '' else 'with check (' || p.checando || ')' end
      );
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------- Storage
-- síndico abre os arquivos do laudo do próprio pedido (bucket privado "laudos")
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'demo_participantes_leem_arquivos_do_laudo') then
    create policy demo_participantes_leem_arquivos_do_laudo on storage.objects for select to authenticated
      using (
        bucket_id = 'laudos' and exists (
          select 1 from public.laudos l join public.pedidos pe on pe.id = l.pedido_id
          where storage.objects.name = any (l.arquivos) and (pe.sindico_id = auth.uid() or pe.prestador_id = auth.uid())
        )
      );
  end if;
  -- cada usuário lê o que ele mesmo enviou (pasta <user_id>/...)
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'demo_le_propria_pasta') then
    create policy demo_le_propria_pasta on storage.objects for select to authenticated
      using (bucket_id in ('documentos', 'laudos', 'portfolio') and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

-- ------------------------------------------------------------------ Realtime
-- o técnico vê o pedido do síndico aparecer na hora (outra aba/aparelho)
do $$
declare
  t text;
begin
  foreach t in array array['pedidos', 'pagamentos', 'contestacoes', 'notificacoes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Conferência: lista as políticas criadas por este arquivo
select tablename, policyname, cmd from pg_policies where policyname like 'demo\_%' order by tablename, policyname;
