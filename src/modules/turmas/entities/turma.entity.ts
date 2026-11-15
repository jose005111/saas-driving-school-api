import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CategoriaCarta } from '../../formacao/entities/categoria-carta.entity';
import { Curriculo } from '../../formacao/entities/curriculo.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Instrutor } from '../../pessoal/entities/instrutor.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('turma')
export class Turma {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @Column({ type: 'uuid', name: 'curriculo_id', nullable: true })
  curriculoId!: string | null;

  @Column({ type: 'uuid', name: 'instrutor_responsavel_id', nullable: true })
  instrutorResponsavelId!: string | null;

  @Column({ type: 'varchar', name: 'codigo', length: 40 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 150 })
  nome!: string;

  @Column({ type: 'smallint', name: 'ano' })
  ano!: number;

  @Column({ type: 'varchar', name: 'turno', length: 10 })
  turno!: string;

  @Column({ type: 'date', name: 'data_inicio' })
  dataInicio!: string;

  @Column({ type: 'date', name: 'data_fim_prevista' })
  dataFimPrevista!: string;

  @Column({ type: 'date', name: 'data_fim_real', nullable: true })
  dataFimReal!: string | null;

  @Column({ type: 'smallint', name: 'vagas' })
  vagas!: number;

  @Column({ type: 'smallint', name: 'dias_semana', array: true })
  diasSemana!: number[];

  @Column({ type: 'time', name: 'hora_inicio' })
  horaInicio!: string;

  @Column({ type: 'time', name: 'hora_fim' })
  horaFim!: string;

  @Column({ type: 'varchar', name: 'local', length: 150, nullable: true })
  local!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;

  @ManyToOne(() => Curriculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'curriculo_id' })
  curriculo?: Curriculo;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'instrutor_responsavel_id' })
  instrutorResponsavel?: Instrutor;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
