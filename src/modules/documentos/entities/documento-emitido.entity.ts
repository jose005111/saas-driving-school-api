import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Pagamento } from '../../financeiro/entities/pagamento.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('documento_emitido')
export class DocumentoEmitido {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'varchar', name: 'tipo', length: 25 })
  tipo!: string;

  @Column({ type: 'varchar', name: 'numero', length: 40, nullable: true })
  numero!: string | null;

  @Column({ type: 'uuid', name: 'estudante_id', nullable: true })
  estudanteId!: string | null;

  @Column({ type: 'uuid', name: 'matricula_id', nullable: true })
  matriculaId!: string | null;

  @Column({ type: 'uuid', name: 'pagamento_id', nullable: true })
  pagamentoId!: string | null;

  @Column({ type: 'varchar', name: 'ficheiro_key', length: 400 })
  ficheiroKey!: string;

  @Column({ type: 'varchar', name: 'hash_sha256', length: 64 })
  hashSha256!: string;

  @Column({ type: 'uuid', name: 'gerado_por', nullable: true })
  geradoPor!: string | null;

  @Column({ type: 'timestamptz', name: 'gerado_em' })
  geradoEm!: Date;

  @Column({ type: 'timestamptz', name: 'anulado_em', nullable: true })
  anuladoEm!: Date | null;

  @Column({ type: 'uuid', name: 'anulado_por', nullable: true })
  anuladoPor!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_anulacao',
    length: 300,
    nullable: true,
  })
  motivoAnulacao!: string | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Pagamento, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'pagamento_id' })
  pagamento?: Pagamento;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'gerado_por' })
  gerado?: Utilizador;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'anulado_por' })
  anulado?: Utilizador;
}
