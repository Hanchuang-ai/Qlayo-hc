import {expect,it} from 'vitest';
import {cityPresets,matchCity} from './location-presets';
it('resolves all city names, including overlaps, without falling back to provincial capitals',()=>{
 expect(cityPresets).toHaveLength(351);
 for(const city of cityPresets){
  expect(matchCity(city.full),city.full).toBe(city);
  expect(matchCity(city.province+city.full),city.province+city.full).toBe(city);
  if(city.name!=='吉林')expect(matchCity(city.province+city.name),city.province+city.name).toBe(city);
 }
 expect(matchCity('安徽省马鞍山市')).toMatchObject({name:'马鞍山'});
 expect(matchCity('河南平顶山市')).toMatchObject({name:'平顶山',province:'河南'});
 expect(matchCity('陕西安康市')).toMatchObject({name:'安康',province:'陕西'});
 expect(matchCity('青海西宁市')).toMatchObject({name:'西宁',province:'青海'});
 expect(matchCity('青海省海南藏族自治州')).toMatchObject({name:'海南州',province:'青海'});
 expect(matchCity('海南省海口市')).toMatchObject({name:'海口',province:'海南'});
 expect(matchCity('吉林省长春市')?.name).toBe('长春');
 expect(matchCity('吉林市船营区')?.name).toBe('吉林');
 expect(matchCity('云南省大理市')?.name).toBe('大理');
 expect(matchCity('北京市朝阳区')?.name).toBe('北京');
 expect(matchCity('北京市朝阳工业园')?.name).toBe('北京');
 expect(matchCity('上海市中山公园')?.name).toBe('上海');
 expect(matchCity('上海河南路')?.name).toBe('上海');
 for(const text of ['吉林省','四川省','海南省','吉林','北京上海','北京市上海市','南京路'])expect(matchCity(text),text).toBeUndefined();
});
