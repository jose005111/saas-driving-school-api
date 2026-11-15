import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity('escola')
export class Escola {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'varchar', name: 'nome', length: 200 })
  nome!: string;

  @Column({ type: 'varchar', name: 'nome_curto', length: 60, nullable: true })
  nomeCurto!: string | null;

  @Column({ type: 'varchar', name: 'slug', length: 60 })
  slug!: string;

  @Column({ type: 'varchar', name: 'nif', length: 30, nullable: true })
  nif!: string | null;

  @Column({ type: 'citext', name: 'email', nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', name: 'telefone', length: 30, nullable: true })
  telefone!: string | null;

  @Column({ type: 'varchar', name: 'website', length: 200, nullable: true })
  website!: string | null;

  @Column({ type: 'varchar', name: 'endereco', length: 300, nullable: true })
  endereco!: string | null;

  @Column({ type: 'varchar', name: 'provincia', length: 80, nullable: true })
  provincia!: string | null;

  @Column({ type: 'varchar', name: 'municipio', length: 80, nullable: true })
  municipio!: string | null;

  @Column({
    type: 'varchar',
    name: 'alvara_numero',
    length: 60,
    nullable: true,
  })
  alvaraNumero!: string | null;

  @Column({ type: 'date', name: 'alvara_validade', nullable: true })
  alvaraValidade!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 12 })
  estado!: string;

  @Column({ type: 'text', name: 'onboarding_passos', array: true })
  onboardingPassos!: string[];

  @Column({
    type: 'timestamptz',
    name: 'onboarding_concluido_em',
    nullable: true,
  })
  onboardingConcluidoEm!: Date | null;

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
}
