import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AulaTeorica } from './aula-teorica.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('presenca')
export class Presenca {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'aula_teorica_id' })
  aulaTeoricaId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'varchar', name: 'estado', length: 12 })
  estado!: string;

  @Column({ type: 'varchar', name: 'observacao', length: 300, nullable: true })
  observacao!: string | null;

  @Column({ type: 'uuid', name: 'registado_por', nullable: true })
  registadoPor!: string | null;

  @Column({ type: 'timestamptz', name: 'registado_em' })
  registadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => AulaTeorica, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'aula_teorica_id' })
  aulaTeorica?: AulaTeorica;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'registado_por' })
  registado?: Utilizador;
}
