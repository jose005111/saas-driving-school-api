import {
  Entity,
  PrimaryColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Filial } from '../../escolas/entities/filial.entity';
import { Utilizador } from './utilizador.entity';

@Entity('utilizador_filial')
export class UtilizadorFilial {
  @PrimaryColumn({ type: 'uuid', name: 'utilizador_id' })
  utilizadorId!: string;

  @PrimaryColumn({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'utilizador_id' })
  utilizador?: Utilizador;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;
}
