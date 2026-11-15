import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity({ name: 'vw_estudante_listagem', synchronize: false })
export class EstudanteListagemView {
  @PrimaryColumn({ type: 'uuid', name: 'id', nullable: false })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'uuid', name: 'filial_id', nullable: true })
  filialId!: string | null;

  @Column({ type: 'integer', name: 'numero', nullable: true })
  numero!: number | null;

  @Column({ type: 'varchar', name: 'nome_completo', nullable: true })
  nomeCompleto!: string | null;

  @Column({ type: 'varchar', name: 'doc_tipo', nullable: true })
  docTipo!: string | null;

  @Column({ type: 'varchar', name: 'doc_numero', nullable: true })
  docNumero!: string | null;

  @Column({ type: 'varchar', name: 'telefone', nullable: true })
  telefone!: string | null;

  @Column({ type: 'citext', name: 'email', nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', name: 'estado', nullable: true })
  estado!: string | null;

  @Column({ type: 'varchar', name: 'foto_key', nullable: true })
  fotoKey!: string | null;

  @Column({ type: 'timestamptz', name: 'criado_em', nullable: true })
  criadoEm!: Date | null;

  @Column({ type: 'uuid', name: 'matricula_id', nullable: true })
  matriculaId!: string | null;

  @Column({ type: 'varchar', name: 'matricula_codigo', nullable: true })
  matriculaCodigo!: string | null;

  @Column({ type: 'varchar', name: 'matricula_estado', nullable: true })
  matriculaEstado!: string | null;

  @Column({ type: 'uuid', name: 'categoria_id', nullable: true })
  categoriaId!: string | null;

  @Column({ type: 'varchar', name: 'categoria_codigo', nullable: true })
  categoriaCodigo!: string | null;

  @Column({ type: 'uuid', name: 'turma_id', nullable: true })
  turmaId!: string | null;

  @Column({ type: 'varchar', name: 'turma_codigo', nullable: true })
  turmaCodigo!: string | null;

  @Column({ type: 'smallint', name: 'turma_ano', nullable: true })
  turmaAno!: number | null;

  @Column({ type: 'numeric', name: 'valor_em_atraso', nullable: true })
  valorEmAtraso!: string | null;
}
